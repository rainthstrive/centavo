import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { mortgagePayment } from '../../goals/calc';
import { t } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import {
  archiveGoal,
  contribute,
  getGoal,
  linkInvestment,
  listContributions,
  setInfonavitBalance,
  unlinkInvestment,
  undoContribution,
  type Contribution,
  type GoalOverview,
} from '../../repos/goals';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { GoalProgress } from '../GoalProgress';
import { fullDate, goalAdvice, toneClass } from '../goalText';
import { MoneyInput } from '../MoneyInput';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
import { listInvestments, type Investment } from '../../repos/investments';
import { investmentKinds, liquidityText } from '../investmentText';
import { BigLink } from '../BigButton';

/** Centavos a texto para un campo editable: 150000 → '1500.00'; cero → vacío. */
const toText = (cents: number) => (cents ? (cents / 100).toFixed(2) : '');

/**
 * Pantalla de una meta (`#/metas/:id`): avance, consejo de cuánto apartar, apartar o sacar dinero con
 * Deshacer, historial y, en la meta de casa, desglose, saldo de Infonavit y simulador de crédito.
 */
export function GoalDetailScreen() {
  const db = useDb();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [goal, setGoal] = useState<GoalOverview | null | undefined>(undefined);
  const [moves, setMoves] = useState<Contribution[]>([]);
  const [amountText, setAmountText] = useState('');
  const [amountError, setAmountError] = useState<string | false>(false);
  const [last, setLast] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  /** Recarga la meta y sus movimientos; devuelve la meta para usarla en el mensaje. */
  async function load() {
    const g = await getGoal(db, id, today());
    setGoal(g ?? null);
    setMoves(await listContributions(db, id));
    return g;
  }

  useEffect(() => {
    load();
  }, [db, id]);

  /**
   * Aparta (`sign` 1) o saca (`sign` -1) lo escrito. Si se intenta sacar más de lo apartado, el error se muestra
   * junto al campo.
   */
  async function move(sign: 1 | -1) {
    const amount = parseAmount(amountText);
    if (!amount) {
      setAmountError(t('expense.amountError'));
      return;
    }
    try {
      const moveId = await contribute(db, id, sign * amount, today());
      setLast(moveId);
      setAmountText('');
      const g = await load();
      setMessage(
        `${sign > 0 ? 'Apartaste' : 'Sacaste'} ${formatMoney(amount)}. ${g ? `Llevas ${formatMoney(g.plan.saved)}.` : ''}${
          g?.plan.reached && sign > 0 ? ' 🎉 ¡Lo lograste!' : ''
        }`,
      );
    } catch (err) {
      setAmountError(err instanceof Error ? err.message : String(err));
    }
  }

  /** Deshace el último apartar o sacar. */
  async function undo() {
    if (!last) return;
    await undoContribution(db, last);
    setLast(null);
    setMessage(t('expense.undone'));
    await load();
  }

  /** Archiva la meta y regresa a Mis metas, que ofrece deshacer. */
  async function remove() {
    await archiveGoal(db, id);
    navigate('/metas', { state: { archived: id } });
  }

  if (goal === undefined) return null;
  if (goal === null) return <p className="text-xl">Esta meta ya no está en tu lista.</p>;
  const advice = goalAdvice(goal);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="flex items-center gap-3 text-3xl font-bold">
        <span aria-hidden="true">{goal.icon}</span>
        {goal.name}
      </h1>
      <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <GoalProgress goal={goal} />
        <p className={`rounded-xl px-3 py-2 text-lg font-semibold ring-2 ${toneClass[advice.tone]}`}>{advice.text}</p>
      </section>

      <section aria-label="Apartar o sacar dinero" className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <MoneyInput
          label={t('goal.amount')}
          value={amountText}
          onChange={(v) => {
            setAmountText(v);
            setAmountError(false);
          }}
          error={amountError}
        />
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => move(1)} className="min-h-16 rounded-2xl bg-emerald-800 px-3 text-xl font-bold text-white">
            ➕ {t('goal.add')}
          </button>
          <button type="button" onClick={() => move(-1)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-3 text-xl font-bold">
            ➖ {t('goal.withdraw')}
          </button>
        </div>
      </section>
      <UndoToast message={message} onUndo={last ? undo : undefined} />

      <InvestmentsSection goal={goal} onChange={load} />

      {goal.home && <HomeSection goal={goal} onChange={load} />}

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">{t('goal.history')}</h2>
        {moves.length === 0 && <p className="text-lg">{t('goal.noHistory')}</p>}
        <ul className="flex flex-col gap-2">
          {moves.map((m) => (
            <li key={m.id} className="flex items-baseline justify-between gap-3 rounded-2xl bg-white p-4 text-lg ring-1 ring-stone-200">
              <span>{m.amount > 0 ? 'Apartaste' : 'Sacaste'} el {fullDate(m.date)}</span>
              <span className={`font-bold ${m.amount < 0 ? 'text-red-900' : ''}`}>
                {m.amount < 0 ? '−' : '+'}{formatMoney(Math.abs(m.amount))}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 border-t-2 border-stone-200 pt-6">
        {!confirmRemove ? (
          <button type="button" onClick={() => setConfirmRemove(true)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold">
            {t('goal.remove')}
          </button>
        ) : (
          <div role="group" aria-label={t('goal.remove')} className="flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700">
            <p className="text-xl font-semibold text-red-900">{t('goal.removeConfirm')}</p>
            <button type="button" onClick={remove} className="min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white">
              {t('goal.removeYes')}
            </button>
            <button type="button" onClick={() => setConfirmRemove(false)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold">
              {t('goal.removeNo')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

/** Desglose de la meta de casa, saldo Infonavit y simulador de crédito. */
function HomeSection({ goal, onChange }: { goal: GoalOverview; onChange: () => Promise<unknown> }) {
  const db = useDb();
  const ids = useId();
  const home = goal.home!;
  const [infonavitText, setInfonavitText] = useState(toText(goal.infonavit));
  const [infonavitMsg, setInfonavitMsg] = useState('');
  const [loanText, setLoanText] = useState(toText(home.loan));
  const [rateText, setRateText] = useState('');
  const [years, setYears] = useState(20);
  const [incomeText, setIncomeText] = useState('');

  /** Guarda el saldo de Infonavit; cuenta como parte de lo que llevas para la casa. */
  async function saveInfonavit() {
    const amount = infonavitText.trim() === '' ? 0 : parseAmount(infonavitText);
    if (amount === null) {
      setInfonavitMsg('Escribe una cantidad, por ejemplo 85000');
      return;
    }
    await setInfonavitBalance(db, goal.id, amount);
    await onChange();
    setInfonavitMsg(`Guardamos tu saldo de Infonavit: ${formatMoney(amount)}`);
  }

  const loan = parseAmount(loanText);
  const rate = Number(rateText.replace(',', '.'));
  const income = parseAmount(incomeText);
  const payment = loan && rateText.trim() !== '' && Number.isFinite(rate) && rate >= 0 && rate < 100 ? mortgagePayment(loan, rate, years) : null;
  const share = payment && income ? Math.round((payment / income) * 100) : null;

  return (
    <>
      <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <h2 className="text-2xl font-bold">Cuánto necesitas juntar</h2>
        <dl className="flex flex-col gap-2 text-lg">
          <div className="flex justify-between gap-3"><dt>Precio de la casa</dt><dd className="font-bold">{formatMoney(home.price)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Enganche ({home.downPaymentPct} %)</dt><dd className="font-bold">{formatMoney(home.downPayment)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Escrituración y avalúo ({home.closingCostsPct} %)</dt><dd className="font-bold">{formatMoney(home.closingCosts)}</dd></div>
          <div className="flex justify-between gap-3 border-t-2 border-stone-200 pt-2"><dt className="font-bold">Total a juntar</dt><dd className="font-bold">{formatMoney(goal.plan.target)}</dd></div>
          <div className="flex justify-between gap-3 text-stone-700"><dt>Lo que pedirías prestado</dt><dd>{formatMoney(home.loan)}</dd></div>
        </dl>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <MoneyInput
          label={t('goal.infonavit')}
          value={infonavitText}
          onChange={setInfonavitText}
          hint={t('goal.infonavitHint')}
          size="normal"
        />
        <button type="button" onClick={saveInfonavit} className="min-h-16 rounded-2xl border-2 border-emerald-800 bg-white px-5 text-xl font-bold text-emerald-900">
          {t('goal.infonavitSave')}
        </button>
        <p aria-live="polite" className="text-lg font-semibold">{infonavitMsg}</p>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <h2 className="text-2xl font-bold">{t('goal.simulator')}</h2>
        <MoneyInput label={t('goal.loan')} value={loanText} onChange={setLoanText} size="normal" />
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-rate`} className="text-xl font-semibold">{t('goal.rate')}</label>
          <input
            id={`${ids}-rate`}
            inputMode="decimal"
            value={rateText}
            onChange={(e) => setRateText(e.target.value)}
            aria-describedby={`${ids}-rate-hint`}
            className="min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl font-bold"
          />
          <p id={`${ids}-rate-hint`} className="text-stone-600">{t('goal.rateHint')}</p>
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-xl font-semibold">{t('goal.years')}</legend>
          <div className="grid grid-cols-4 gap-2">
            {[10, 15, 20, 30].map((y) => (
              <Choice key={y} selected={years === y} onClick={() => setYears(y)}>{y} años</Choice>
            ))}
          </div>
        </fieldset>
        <MoneyInput label={t('goal.income')} value={incomeText} onChange={setIncomeText} size="normal" />
        <div aria-live="polite" className="rounded-xl bg-stone-100 p-4 text-lg">
          {payment === null ? (
            <p>Escribe la tasa de interés para ver tu pago al mes.</p>
          ) : (
            <>
              <p className="text-xl">Pagarías unos <strong>{formatMoney(payment)}</strong> al mes durante {years} años.</p>
              {share !== null && (
                <p className={share > 35 ? 'font-bold text-amber-950' : ''}>
                  {share > 35 ? '⚠️ ' : ''}Es el {share} % de tu ingreso mensual.
                </p>
              )}
              <p className="mt-2 text-base text-stone-700">{t('goal.simNote')}</p>
            </>
          )}
        </div>
      </section>
    </>
  );
}

/**
 * Inversiones ligadas a la meta: lo que valen, cuánto se puede usar ya y cuánto no (PPR), y elegir cuáles son
 * para esta meta. Una inversión es para una sola meta; elegir una de otra meta la pasa a esta.
 */
function InvestmentsSection({ goal, onChange }: { goal: GoalOverview; onChange: () => Promise<unknown> }) {
  const db = useDb();
  const [all, setAll] = useState<Investment[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [message, setMessage] = useState('');
  /** Para deshacer: la inversión que se acaba de ligar o quitar y la meta que tenía antes (null = ninguna). */
  const [last, setLast] = useState<{ accountId: string; before: string | null } | null>(null);

  useEffect(() => {
    listInvestments(db, today()).then(setAll);
  }, [db]);

  const linked = new Set(goal.investments.map((i) => i.accountId));
  const others = (all ?? []).filter((i) => !linked.has(i.account.id));
  const usable = goal.invested - goal.locked;

  /** Liga la inversión a esta meta. */
  async function link(i: Investment) {
    const before = await linkInvestment(db, goal.id, i.account.id);
    setLast({ accountId: i.account.id, before });
    setPicking(false);
    setMessage(`${i.account.name} ahora es para ${goal.name}`);
    await onChange();
  }

  /** Quita la inversión de esta meta (la inversión sigue igual). */
  async function unlink(accountId: string, name: string) {
    await unlinkInvestment(db, accountId);
    setLast({ accountId, before: goal.id });
    setMessage(`${name} ya no es para ${goal.name}`);
    await onChange();
  }

  /** Regresa la liga como estaba. */
  async function undo() {
    if (!last) return;
    if (last.before) await linkInvestment(db, last.before, last.accountId);
    else await unlinkInvestment(db, last.accountId);
    setLast(null);
    setMessage('Listo, lo regresamos como estaba');
    await onChange();
  }

  if (all === null) return null;

  return (
    <section aria-labelledby="goal-inv-title" className="flex flex-col gap-3">
      <h2 id="goal-inv-title" className="text-2xl font-bold">Inversiones para esta meta</h2>
      {goal.investments.length === 0 ? (
        <p className="text-lg">Si tienes una inversión para esta meta, lígala: lo que vale contará en lo que llevas.</p>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
          <dl className="flex flex-col gap-1 text-lg">
            <div className="flex justify-between gap-3"><dt>Valen hoy</dt><dd className="whitespace-nowrap font-bold">{formatMoney(goal.invested)}</dd></div>
            {goal.locked > 0 && (
              <>
                <div className="flex justify-between gap-3"><dt>Puedes usar ya</dt><dd className="whitespace-nowrap font-bold">{formatMoney(usable)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Guardado para tu retiro (PPR o Afore)</dt><dd className="whitespace-nowrap font-bold">{formatMoney(goal.locked)}</dd></div>
              </>
            )}
          </dl>
          {goal.locked > 0 && goal.kind === 'home' && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-lg font-semibold text-amber-950 ring-2 ring-amber-700">
              ⚠️ Tu PPR o Afore cuenta en lo que llevas, pero no es para el enganche: el PPR paga impuestos si lo sacas antes de los 65 años y la Afore se usa al pensionarte.
            </p>
          )}
          <ul className="flex flex-col gap-3">
            {goal.investments.map((i) => (
              <li key={i.accountId} className="flex flex-col gap-2 border-t border-stone-200 pt-3 first:border-t-0 first:pt-0">
                <span className="flex items-baseline justify-between gap-3 text-lg">
                  <span className="flex items-center gap-2 font-semibold [overflow-wrap:anywhere]">
                    <span aria-hidden="true" className="text-2xl">{investmentKinds[i.kind].icon}</span>
                    {i.name}
                  </span>
                  <span className="whitespace-nowrap font-bold">{formatMoney(i.value)}</span>
                </span>
                <span className="text-base text-stone-700">{liquidityText[i.kind]}</span>
                <button type="button" onClick={() => unlink(i.accountId, i.name)} className="min-h-12 self-start rounded-xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold">
                  Ya no es para esta meta
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <UndoToast message={message} onUndo={last ? undo : undefined} />

      {others.length > 0 && !picking && (
        <button type="button" onClick={() => setPicking(true)} className="min-h-16 rounded-2xl border-2 border-emerald-800 bg-white px-5 text-xl font-bold text-emerald-900">
          📈 Ligar una inversión a esta meta
        </button>
      )}
      {picking && (
        <fieldset className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
          <legend className="text-xl font-semibold">¿Qué inversión es para {goal.name}?</legend>
          {others.map((i) => (
            <Choice key={i.account.id} selected={false} onClick={() => link(i)}>
              <span className="flex w-full items-center gap-3 text-left">
                <span aria-hidden="true" className="text-2xl">{investmentKinds[i.kind].icon}</span>
                <span className="flex flex-col">
                  <span>{i.account.name}</span>
                  <span className="text-base font-normal text-stone-700">Vale {formatMoney(i.value)}</span>
                </span>
              </span>
            </Choice>
          ))}
          <p className="text-base text-stone-700">
            Si ya habías apartado en esta meta el dinero que metiste a la inversión, sácalo de lo apartado para no contarlo dos veces.
          </p>
          <button type="button" onClick={() => setPicking(false)} className="min-h-12 rounded-xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold">
            Cancelar
          </button>
        </fieldset>
      )}
      {all.length === 0 && <BigLink to="/cuentas/nueva" icon="➕" label="Agregar una inversión" detail="CETES, fondo, acciones o PPR" detailTone="info" />}
    </section>
  );
}
