import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { addMonths } from '../../bills/dates';
import { t } from '../../i18n';
import { parseAmount } from '../../money/money';
import { addGoal, type GoalKind } from '../../repos/goals';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { today } from '../useMonth';

/** Plazos que se ofrecen como botones, en años. */
const horizons = [1, 2, 3, 5];

/**
 * Pantalla "Nueva meta" (`#/metas/nueva`): una meta general (juntar una cantidad) o comprar casa
 * (precio, % de enganche y % de escrituración), con plazo opcional.
 */
export function NewGoalScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const ids = useId();
  const [kind, setKind] = useState<GoalKind | null>(null);
  const [name, setName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [downPct, setDownPct] = useState(10);
  const [closingText, setClosingText] = useState('6');
  const [years, setYears] = useState<number | null>(3);
  const [errors, setErrors] = useState<{ kind?: boolean; amount?: boolean; closing?: boolean }>({});

  function pick(k: GoalKind) {
    setKind(k);
    setName(k === 'home' ? 'Comprar mi casa' : '');
    setErrors({});
  }

  /** Valida y crea la meta. La fecha meta es hoy más el plazo elegido; sin plazo, la meta no tiene fecha. */
  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    const closing = Number(closingText.replace(',', '.'));
    const bad = {
      kind: !kind,
      amount: !amount,
      closing: kind === 'home' && (!Number.isFinite(closing) || closing < 0 || closing > 30 || closingText.trim() === ''),
    };
    setErrors(bad);
    if (bad.kind || bad.amount || bad.closing || !kind || !amount) return;
    const now = today();
    const targetDate = years ? addMonths(now, years * 12, Number(now.slice(8))) : null;
    const id = await addGoal(
      db,
      kind === 'home'
        ? { kind, name: name || 'Comprar mi casa', homePrice: amount, downPaymentPct: downPct, closingCostsPct: closing, targetDate }
        : { kind, name: name || 'Mi meta', targetAmount: amount, targetDate },
    );
    navigate(`/metas/${id}`);
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('goals.new')}</h1>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t('goal.type')}</legend>
        {errors.kind && <p className="font-semibold text-red-900">Elige para qué quieres ahorrar</p>}
        <div className="grid grid-cols-2 gap-3">
          <Choice selected={kind === 'home'} onClick={() => pick('home')}>
            <span aria-hidden="true" className="text-2xl">🏡</span>
            {t('goal.home')}
          </Choice>
          <Choice selected={kind === 'general'} onClick={() => pick('general')}>
            <span aria-hidden="true" className="text-2xl">🎯</span>
            {t('goal.other')}
          </Choice>
        </div>
      </fieldset>

      {kind && (
        <>
          <label className="flex flex-col gap-2 text-xl font-semibold">
            {t('goal.name')}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={kind === 'general' ? 'Por ejemplo: fondo de emergencia' : undefined}
              className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl font-normal"
            />
          </label>

          <MoneyInput
            label={kind === 'home' ? t('goal.homePrice') : t('goal.target')}
            value={amountText}
            onChange={(v) => {
              setAmountText(v);
              setErrors((er) => ({ ...er, amount: false }));
            }}
            hint={kind === 'home' ? t('goal.homePriceHint') : undefined}
            error={errors.amount && t('expense.amountError')}
          />

          {kind === 'home' && (
            <>
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2 text-xl font-semibold">{t('goal.downPayment')}</legend>
                <div className="grid grid-cols-3 gap-3">
                  {[5, 10, 20].map((p) => (
                    <Choice key={p} selected={downPct === p} onClick={() => setDownPct(p)}>{p} %</Choice>
                  ))}
                </div>
              </fieldset>
              <div className="flex flex-col gap-2">
                <label htmlFor={`${ids}-closing`} className="text-xl font-semibold">{t('goal.closing')}</label>
                <input
                  id={`${ids}-closing`}
                  inputMode="decimal"
                  value={closingText}
                  onChange={(e) => {
                    setClosingText(e.target.value);
                    setErrors((er) => ({ ...er, closing: false }));
                  }}
                  aria-describedby={`${ids}-closing-hint`}
                  aria-invalid={errors.closing || undefined}
                  className="min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-3xl font-bold"
                />
                <p id={`${ids}-closing-hint`} className={errors.closing ? 'font-semibold text-red-900' : 'text-stone-600'}>
                  {errors.closing ? 'Escribe un porcentaje entre 0 y 30' : t('goal.closingHint')}
                </p>
              </div>
            </>
          )}

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xl font-semibold">{t('goal.when')}</legend>
            <div className="grid grid-cols-2 gap-3">
              {horizons.map((y) => (
                <Choice key={y} selected={years === y} onClick={() => setYears(y)}>
                  En {y} {y === 1 ? 'año' : 'años'}
                </Choice>
              ))}
              <Choice selected={years === null} onClick={() => setYears(null)}>{t('goal.noDate')}</Choice>
            </div>
          </fieldset>
        </>
      )}

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        {t('goal.save')}
      </button>
    </form>
  );
}
