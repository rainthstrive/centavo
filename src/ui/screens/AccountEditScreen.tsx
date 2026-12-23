import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { t } from '../../i18n';
import { parseAmount } from '../../money/money';
import { addAccount, archiveAccount, getAccount, INVESTMENT_KINDS, listAccounts, updateAccount, type AccountType, type InvestmentKind } from '../../repos/accounts';
import { setValue } from '../../repos/investments';
import { investmentKinds } from '../investmentText';
import { accountIcon } from '../accountText';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { useTools } from '../ToolsContext';

import { syncBillReminders } from '../../bills/sync';
import { today as todayIso } from '../useMonth';
import { MoneyInput } from '../MoneyInput';

/** Tipos de cuenta que se ofrecen (los préstamos llegan más adelante). */
const types: { type: AccountType; label: 'account.cash' | 'account.debit' | 'account.credit' | 'account.investment' }[] = [
  { type: 'cash', label: 'account.cash' },
  { type: 'debit', label: 'account.debit' },
  { type: 'credit', label: 'account.credit' },
  { type: 'investment', label: 'account.investment' },
];

/** Centavos a texto para un campo editable; cero se deja vacío. */
const toText = (cents: number) => (cents === 0 ? '' : String(cents / 100));

/**
 * Alta y cambio de una cuenta. El saldo de hoy se pide en positivo; en tarjetas es lo que se debe y
 * en inversiones es lo que has puesto (lo que vale hoy se anota aparte).
 */
export function AccountEditScreen() {
  const db = useDb();
  const tools = useTools();
  const navigate = useNavigate();
  const { id } = useParams();
  const nameId = useId();
  const [loaded, setLoaded] = useState(!id);
  const [type, setType] = useState<AccountType>('debit');
  const [name, setName] = useState('');
  const [balanceText, setBalanceText] = useState('');
  const [canRemove, setCanRemove] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [cutText, setCutText] = useState('');
  const [payText, setPayText] = useState('');
  const [limitText, setLimitText] = useState('');
  const [kind, setKind] = useState<InvestmentKind>('cetes');
  const [valueText, setValueText] = useState('');
  /** Mes desde el que se tiene la inversión, 'YYYY-MM' (vacío = no se sabe). */
  const [sinceText, setSinceText] = useState('');
  const [errors, setErrors] = useState<{ name?: boolean; balance?: boolean; cut?: boolean; pay?: boolean; limit?: boolean; value?: boolean }>({});
  /** Lo que se movió desde que se creó la cuenta; se respeta al cambiar el saldo de hoy. */
  const [movedSinceOpening, setMoved] = useState(0);

  useEffect(() => {
    if (!id) return;
    getAccount(db, id).then((a) => {
      if (!a) return navigate('/cuentas', { replace: true });
      setType(a.type);
      setName(a.name);
      setBalanceText(toText(Math.max(0, a.type === 'credit' ? -a.balance : a.balance)));
      setMoved(a.balance - a.openingBalance);
      setCutText(a.statementDay ? String(a.statementDay) : '');
      setPayText(a.paymentDay ? String(a.paymentDay) : '');
      setLimitText(a.creditLimit ? String(a.creditLimit / 100) : '');
      if (a.investmentKind) setKind(a.investmentKind);
      setSinceText(a.openedOn.slice(0, 7));
      setLoaded(true);
    });
    listAccounts(db).then((list) => setCanRemove(list.length > 1));
  }, [db, id]);

  const isCredit = type === 'credit';
  const isInvestment = type === 'investment';
  /** Al crear una inversión se puede anotar de una vez cuánto vale hoy; al editarla, eso se hace en su pantalla. */
  const asksValue = isInvestment && !id;
  /**
   * En la Afore no se pregunta lo aportado: casi todo lo ponen tu patrón y el gobierno. Se anota su saldo como
   * "vale hoy" y lo aportado queda en lo que tú le metas con "Pasar dinero" (aportaciones voluntarias).
   */
  const isAfore = isInvestment && kind === 'afore';

  /**
   * La persona escribe el saldo de HOY; se guarda como saldo inicial = hoy − lo que se movió desde el alta,
   * así los movimientos ya registrados siguen sumando bien.
   */
  async function save(e: FormEvent) {
    e.preventDefault();
    const typed = balanceText.trim() === '' ? 0 : parseAmount(balanceText);
    const day = (text: string) => (text.trim() === '' ? null : Number(text));
    const badDay = (text: string) => { const d = day(text); return d !== null && (!Number.isInteger(d) || d < 1 || d > 31); };
    const limit = limitText.trim() === '' ? null : parseAmount(limitText);
    const value = asksValue && valueText.trim() !== '' ? parseAmount(valueText) : undefined;
    const bad = {
      name: !name.trim(),
      balance: typed === null,
      cut: isCredit && badDay(cutText),
      pay: isCredit && badDay(payText),
      limit: isCredit && limitText.trim() !== '' && limit === null,
      value: value === null,
    };
    setErrors(bad);
    if (Object.values(bad).some(Boolean) || typed === null) return;
    const today = isCredit ? -typed : typed;
    const input = {
      name,
      type,
      openingBalance: today - movedSinceOpening,
      statementDay: day(cutText),
      paymentDay: day(payText),
      creditLimit: limit,
      investmentKind: isInvestment ? kind : null,
      openedOn: isInvestment && /^\d{4}-\d{2}$/.test(sinceText) && sinceText <= todayIso().slice(0, 7) ? `${sinceText}-01` : null,
    };
    if (id) await updateAccount(db, id, input);
    else {
      const newId = await addAccount(db, input);
      if (value != null) await setValue(db, newId, todayIso(), value);
    }
    // Con fechas de tarjeta, pedimos permiso para avisar antes de la fecha límite.
    void syncBillReminders(db, todayIso(), isCredit && !!input.statementDay && !!input.paymentDay);
    // Una inversión que se editó regresa a su pantalla; lo demás regresa a Mis cuentas.
    if (id && isInvestment) navigate(-1);
    else navigate('/cuentas', { state: { saved: `${t('account.saved')}: ${name.trim()}` } });
  }

  /** Archiva la cuenta (sus movimientos se quedan) y regresa a Mis cuentas, que ofrece deshacer. */
  async function remove() {
    if (!id) return;
    await archiveAccount(db, id);
    navigate('/cuentas', { state: { archived: id } });
  }

  if (!loaded) return null;

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t(id ? 'account.editTitle' : 'account.newTitle')}</h1>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t('account.type')}</legend>
        {types.filter((o) => o.type !== 'investment' || tools.investments || type === 'investment').map((o) => (
          <Choice key={o.type} selected={type === o.type} onClick={() => setType(o.type)}>
            <span aria-hidden="true" className="text-2xl">{accountIcon[o.type]}</span>
            {t(o.label)}
          </Choice>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={nameId} className="text-xl font-semibold">{t('account.name')}</label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setErrors((er) => ({ ...er, name: false }));
          }}
          aria-describedby={`${nameId}-hint`}
          aria-invalid={errors.name || undefined}
          className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-2xl outline-none focus:border-emerald-800"
        />
        <p id={`${nameId}-hint`} className={errors.name ? 'font-semibold text-red-900' : 'text-stone-600'}>
          {errors.name ? t('account.nameError') : t('account.nameHint')}
        </p>
      </div>

      {isInvestment && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-xl font-semibold">{t('account.investmentKind')}</legend>
          {INVESTMENT_KINDS.map((k) => (
            <Choice key={k} selected={kind === k} onClick={() => setKind(k)}>
              <span className="flex w-full items-center gap-3 text-left">
                <span aria-hidden="true" className="text-2xl">{investmentKinds[k].icon}</span>
                <span className="flex flex-col">
                  <span>{investmentKinds[k].label}</span>
                  <span className="text-base font-normal text-stone-700">{investmentKinds[k].hint}</span>
                </span>
              </span>
            </Choice>
          ))}
        </fieldset>
      )}

      {!isAfore && <MoneyInput
        label={t(isCredit ? 'account.debt' : isInvestment ? 'account.contributed' : 'account.balance')}
        value={balanceText}
        onChange={(v) => {
          setBalanceText(v);
          setErrors((er) => ({ ...er, balance: false }));
        }}
        hint={t(isInvestment ? 'account.contributedHint' : 'account.balanceHint')}
        error={errors.balance && t('account.balanceError')}
        size="normal"
      />}

      {isInvestment && !isAfore && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${nameId}-since`} className="text-xl font-semibold">¿Desde cuándo la tienes? (si lo sabes)</label>
          <input
            id={`${nameId}-since`}
            type="month"
            value={sinceText}
            max={todayIso().slice(0, 7)}
            onChange={(e) => setSinceText(e.target.value)}
            aria-describedby={`${nameId}-since-hint`}
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-2xl outline-none focus:border-emerald-800"
          />
          <p id={`${nameId}-since-hint`} className="text-stone-600">
            Sirve para calcular cuánto rinde al año. Si fuiste metiendo dinero poco a poco, pon un mes de en medio.
          </p>
        </div>
      )}

      {asksValue && (
        <MoneyInput
          label={isAfore ? '¿Cuánto tienes hoy en tu Afore?' : t('account.valueToday')}
          value={valueText}
          onChange={(v) => {
            setValueText(v);
            setErrors((er) => ({ ...er, value: false }));
          }}
          hint={isAfore ? 'Viene en tu estado de cuenta de la Afore o en la app AforeMóvil.' : t('account.valueTodayHint')}
          error={errors.value && 'Escribe una cantidad o déjalo vacío'}
          size="normal"
        />
      )}

      {isCredit && (
        <section className="flex flex-col gap-4 rounded-2xl bg-surface p-4 ring-1 ring-stone-200">
          <p className="text-lg">Con estos datos te decimos cuánto pagar para no generar intereses y te avisamos antes de la fecha límite. Vienen en tu estado de cuenta.</p>
          <DayInput label="Día de corte" value={cutText} onChange={(v) => { setCutText(v); setErrors((er) => ({ ...er, cut: false })); }} error={errors.cut} />
          <DayInput label="Día límite de pago" value={payText} onChange={(v) => { setPayText(v); setErrors((er) => ({ ...er, pay: false })); }} error={errors.pay} />
          <MoneyInput
            label="Límite de crédito (si quieres)"
            value={limitText}
            onChange={(v) => { setLimitText(v); setErrors((er) => ({ ...er, limit: false })); }}
            error={errors.limit && 'Escribe una cantidad o déjalo vacío'}
            size="normal"
          />
        </section>
      )}

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        {t('account.save')}
      </button>

      {id && (
        <section className="flex flex-col gap-3 border-t-2 border-stone-200 pt-6">
          {!canRemove ? (
            <p className="text-lg text-stone-700">{t('account.lastOne')}</p>
          ) : !confirmRemove ? (
            <button type="button" onClick={() => setConfirmRemove(true)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
              {t('account.remove')}
            </button>
          ) : (
            <div role="group" aria-label={t('account.remove')} className="flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700">
              <p className="text-xl font-semibold text-red-900">{t('account.removeConfirm')}</p>
              <button type="button" onClick={remove} className="min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white">
                {t('account.removeYes')}
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
                {t('account.removeNo')}
              </button>
            </div>
          )}
        </section>
      )}
    </form>
  );
}

/** Campo para un día del mes (corte o pago de tarjeta). */
function DayInput({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xl font-semibold">{label}</label>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error || undefined}
        aria-describedby={`${id}-hint`}
        className="min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-2xl outline-none focus:border-emerald-800"
      />
      <p id={`${id}-hint`} className={error ? 'font-semibold text-red-900' : 'text-stone-600'}>
        {error ? 'Escribe un día del 1 al 31' : 'Solo el día, del 1 al 31.'}
      </p>
    </div>
  );
}
