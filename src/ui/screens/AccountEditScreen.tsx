import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { t } from '../../i18n';
import { parseAmount } from '../../money/money';
import { addAccount, archiveAccount, getAccount, listAccounts, updateAccount, type AccountType } from '../../repos/accounts';
import { accountIcon } from '../accountText';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { syncBillReminders } from '../../bills/sync';
import { today as todayIso } from '../useMonth';
import { MoneyInput } from '../MoneyInput';

/** Tipos de cuenta que se ofrecen (inversión y préstamo llegan en la fase 2). */
const types: { type: AccountType; label: 'account.cash' | 'account.debit' | 'account.credit' }[] = [
  { type: 'cash', label: 'account.cash' },
  { type: 'debit', label: 'account.debit' },
  { type: 'credit', label: 'account.credit' },
];

/** Centavos a texto para un campo editable; cero se deja vacío. */
const toText = (cents: number) => (cents === 0 ? '' : String(cents / 100));

/** Alta y cambio de una cuenta. El saldo de hoy se pide en positivo; en tarjetas es lo que se debe. */
export function AccountEditScreen() {
  const db = useDb();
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
  const [errors, setErrors] = useState<{ name?: boolean; balance?: boolean; cut?: boolean; pay?: boolean; limit?: boolean }>({});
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
      setLoaded(true);
    });
    listAccounts(db).then((list) => setCanRemove(list.length > 1));
  }, [db, id]);

  const isCredit = type === 'credit';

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
    const bad = {
      name: !name.trim(),
      balance: typed === null,
      cut: isCredit && badDay(cutText),
      pay: isCredit && badDay(payText),
      limit: isCredit && limitText.trim() !== '' && limit === null,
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
    };
    if (id) await updateAccount(db, id, input);
    else await addAccount(db, input);
    // Con fechas de tarjeta, pedimos permiso para avisar antes de la fecha límite.
    void syncBillReminders(db, todayIso(), isCredit && !!input.statementDay && !!input.paymentDay);
    navigate('/cuentas', { state: { saved: `${t('account.saved')}: ${name.trim()}` } });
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
        {types.map((o) => (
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
          className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl outline-none focus:border-emerald-800"
        />
        <p id={`${nameId}-hint`} className={errors.name ? 'font-semibold text-red-800' : 'text-stone-600'}>
          {errors.name ? t('account.nameError') : t('account.nameHint')}
        </p>
      </div>

      <MoneyInput
        label={t(isCredit ? 'account.debt' : 'account.balance')}
        value={balanceText}
        onChange={(v) => {
          setBalanceText(v);
          setErrors((er) => ({ ...er, balance: false }));
        }}
        hint={t('account.balanceHint')}
        error={errors.balance && t('account.balanceError')}
        size="normal"
      />

      {isCredit && (
        <section className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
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
            <button type="button" onClick={() => setConfirmRemove(true)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold">
              {t('account.remove')}
            </button>
          ) : (
            <div role="group" aria-label={t('account.remove')} className="flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700">
              <p className="text-xl font-semibold text-red-900">{t('account.removeConfirm')}</p>
              <button type="button" onClick={remove} className="min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white">
                {t('account.removeYes')}
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold">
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
        className="min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl outline-none focus:border-emerald-800"
      />
      <p id={`${id}-hint`} className={error ? 'font-semibold text-red-800' : 'text-stone-600'}>
        {error ? 'Escribe un día del 1 al 31' : 'Solo el día, del 1 al 31.'}
      </p>
    </div>
  );
}
