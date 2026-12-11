import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { budgetOverview, setBudget, type BudgetLine } from '../../repos/budgets';
import { spendByTag, topPayees, type LabelTotal } from '../../repos/labels';
import { listAccounts, ownMoney } from '../../repos/accounts';
import {
  listMovements,
  monthlyTotals,
  removeTransaction,
  restoreTransaction,
  savingsRate,
  shiftMonth,
  type MonthTotals,
  type Movement,
} from '../../repos/transactions';
import { BigLink } from '../BigButton';
import { describeBudget, monthLabel, shortMonthLabel } from '../budgetText';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { UndoToast } from '../UndoToast';
import { currentMonth } from '../useMonth';

/** Lo que manda la pantalla de límites al regresar, para mostrar el mensaje y poder deshacer. */
type BudgetChange = { message: string; categoryId: string; previous: number | null };
/** Una acción que se puede deshacer, con su mensaje. */
type Undo = { message: string; run: () => Promise<void> };

/** Cuánto entró, cuánto salió y en qué, mes por mes. Legible sin saber leer gráficas. */
export function SummaryScreen() {
  const db = useDb();
  const thisMonth = currentMonth();
  const [params, setParams] = useSearchParams();
  const requested = params.get('mes');
  const month = requested && /^\d{4}-\d{2}$/.test(requested) && requested <= thisMonth ? requested : thisMonth;
  const location = useLocation();
  const navigate = useNavigate();
  const change = (location.state as { budgetChange?: BudgetChange } | null)?.budgetChange;

  const [lines, setLines] = useState<BudgetLine[] | null>(null);
  const [trend, setTrend] = useState<MonthTotals[]>([]);
  const [totals, setTotals] = useState<MonthTotals>({ month, income: 0, expense: 0 });
  const [moves, setMoves] = useState<Movement[]>([]);
  const [byTag, setByTag] = useState<LabelTotal[]>([]);
  const [byPayee, setByPayee] = useState<LabelTotal[]>([]);
  const [haveNow, setHaveNow] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(
    change ? { message: change.message, run: () => setBudget(db, change.categoryId, thisMonth, change.previous ?? 0) } : null,
  );
  const [message, setMessage] = useState(change?.message ?? '');

  /** Carga todo lo del mes elegido. */
  async function load() {
    // La tendencia siempre termina en el mes actual para poder saltar a cualquiera de los últimos 12.
    const [l, tr, [tot], mv, tg, py] = await Promise.all([
      budgetOverview(db, month),
      monthlyTotals(db, thisMonth, 12),
      monthlyTotals(db, month, 1),
      listMovements(db, month),
      spendByTag(db, month),
      topPayees(db, month),
    ]);
    setHaveNow(ownMoney(await listAccounts(db)));
    setByTag(tg);
    setByPayee(py);
    setLines(l);
    setTrend(tr);
    setTotals(tot!);
    setMoves(mv);
  }

  useEffect(() => {
    load();
    setConfirmId(null);
  }, [db, month]);

  /** Cambia de mes (queda en la dirección como `?mes=2026-11`). */
  function goTo(m: string) {
    setParams(m === thisMonth ? {} : { mes: m }, { replace: true });
    setMessage('');
    setUndo(null);
    window.scrollTo(0, 0);
  }

  /** Ejecuta el Deshacer pendiente (un límite cambiado o un movimiento borrado). */
  async function runUndo() {
    if (!undo) return;
    await undo.run();
    if (change) navigate({ search: location.search }, { replace: true, state: null });
    setUndo(null);
    setMessage(t('expense.undone'));
    await load();
  }

  /** Borra un movimiento (y la otra mitad si era transferencia) con opción de deshacer. */
  async function remove(id: string) {
    const rows = await removeTransaction(db, id);
    setConfirmId(null);
    if (rows.length) {
      setUndo({ message: t('stats.deleted'), run: () => restoreTransaction(db, rows) });
      setMessage(t('stats.deleted'));
    }
    await load();
  }

  const left = totals.income - totals.expense;
  const rate = savingsRate(totals);
  const visible = (lines ?? []).filter((l) => l.spent > 0 || l.limit !== null);
  // Sin límite, la barra compara contra la categoría con más gasto; con límite, la barra llena es el límite.
  const maxSpent = Math.max(1, ...visible.map((l) => l.spent));
  // Solo desde el primer mes con movimientos, para no llenar la lista de meses vacíos.
  const firstActive = trend.findIndex((m) => m.income > 0 || m.expense > 0);
  const recentTrend = trend.slice(firstActive === -1 ? trend.length - 1 : firstActive).reverse();
  const maxTrend = Math.max(1, ...trend.flatMap((m) => [m.income, m.expense]));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('summary.title')}</h1>

      <nav aria-label="Elegir mes" className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => goTo(shiftMonth(month, -1))} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold">
          <span aria-hidden="true">◀ </span>{t('stats.prev')}
        </button>
        <p aria-live="polite" className="text-center text-xl font-bold">{monthLabel(month)}</p>
        <button
          type="button"
          onClick={() => goTo(shiftMonth(month, 1))}
          disabled={month >= thisMonth}
          className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold disabled:invisible"
        >
          {t('stats.next')}<span aria-hidden="true"> ▶</span>
        </button>
      </nav>

      <section className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xl">
          <dt>{t('stats.in')}</dt>
          <dd className="text-right font-bold">{lines === null ? '…' : formatMoney(totals.income)}</dd>
          <dt>{t('stats.out')}</dt>
          <dd className="text-right font-bold">{lines === null ? '…' : `− ${formatMoney(totals.expense)}`}</dd>
          {totals.income > 0 && (
            <>
              <dt className="border-t-2 border-stone-300 pt-1 font-semibold">{left < 0 ? t('stats.short') : t('stats.left')}</dt>
              <dd className={`border-t-2 border-stone-300 pt-1 text-right text-2xl font-bold ${left < 0 ? 'text-amber-900' : 'text-emerald-900'}`}>
                {lines === null ? '…' : formatMoney(Math.abs(left))}
              </dd>
            </>
          )}
        </dl>
        <p className="text-lg">{savingsText(rate, totals)}</p>
        {month === thisMonth && haveNow !== null && (
          <p className="text-lg">
            Hoy tienes <strong>{formatMoney(haveNow)}</strong> en efectivo y bancos.
          </p>
        )}
        {totals.income === 0 && month === thisMonth && (
          <Link to="/ingreso" className="text-lg font-bold text-emerald-900 underline">{t('home.addIncome')}</Link>
        )}
      </section>

      <UndoToast message={message} onUndo={undo && message === undo.message ? runUndo : undefined} />

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold">{t('stats.byCategory')}</h2>
        {lines && visible.length === 0 && <p className="text-xl">{t('summary.empty')}</p>}
        <ul className="flex flex-col gap-4">
          {visible.map((l) => {
            const b = describeBudget(l);
            const fill = l.limit !== null ? Math.min(1, l.spent / l.limit) : l.spent / maxSpent;
            return (
              <li key={l.categoryId}>
                <Link to={`/presupuesto/${l.categoryId}`} className="flex flex-col gap-2 rounded-2xl border-2 border-stone-300 bg-white p-4">
                  <span className="flex items-baseline justify-between gap-3 text-xl">
                    <span className="font-semibold"><span aria-hidden="true">{l.icon} </span>{l.name}</span>
                    <span className="font-bold">{formatMoney(l.spent)}</span>
                  </span>
                  <span aria-hidden="true" className="relative block h-4 rounded-full bg-stone-200">
                    <span className={`absolute inset-y-0 left-0 rounded-full ${b?.bar ?? 'bg-emerald-700'}`} style={{ width: `${fill * 100}%` }} />
                  </span>
                  {b && <span className={`text-lg ${b.textClass}`}>{b.text}</span>}
                  <span className="text-lg font-bold text-emerald-900 underline">
                    {l.limit === null ? t('budget.set') : t('budget.change')}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <BigLink to="/presupuesto" icon="🎚️" label={t('summary.setLimits')} />
      </section>

      {byTag.length > 0 && <LabelList title="🏷️ Por etiqueta" items={byTag} />}
      {byPayee.length > 0 && <LabelList title="🏪 Dónde gastaste más" items={byPayee} />}

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">{t('stats.trend')}</h2>
        <p className="text-lg text-stone-700">{t('stats.trendNote')}</p>
        <ul className="flex flex-col gap-2">
          {recentTrend.map((m) => (
            <li key={m.month}>
              <button
                type="button"
                onClick={() => goTo(m.month)}
                aria-current={m.month === month ? 'true' : undefined}
                aria-label={`${monthLabel(m.month)}: te llegó ${formatMoney(m.income)}, gastaste ${formatMoney(m.expense)}`}
                className={`grid w-full grid-cols-[4.5rem_1fr] items-center gap-x-3 rounded-2xl border-2 px-3 py-2 text-left ${
                  m.month === month ? 'border-emerald-800 bg-emerald-50' : 'border-stone-200 bg-white'
                }`}
              >
                <span className="row-span-2 whitespace-nowrap text-lg font-semibold">{shortMonthLabel(m.month)}</span>
                <TrendBar value={m.income} max={maxTrend} className="bg-emerald-700" />
                <TrendBar value={m.expense} max={maxTrend} className="bg-amber-800" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">{t('stats.movements')}</h2>
        {moves.length === 0 && <p className="text-xl">{t('stats.noMovements')}</p>}
        <ul className="flex flex-col gap-3">
          {moves.map((m) => (
            <li key={m.id} className="flex flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
              <span className="flex items-baseline justify-between gap-3 text-lg">
                <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                  {m.transferAccount ? (
                    <><span aria-hidden="true">🔁 </span>{m.amount < 0 ? `Pasaste a ${m.transferAccount}` : `Llegó de ${m.transferAccount}`}</>
                  ) : (
                    <><span aria-hidden="true">{m.icon} </span>{m.payee ?? m.categoryName ?? '—'}</>
                  )}
                </span>
                <span className={`shrink-0 font-bold ${m.amount > 0 && !m.transferAccount ? 'text-emerald-900' : ''}`}>
                  {m.amount > 0 ? '+ ' : '− '}{formatMoney(Math.abs(m.amount))}
                </span>
              </span>
              <span className="text-stone-700">
                {fullDate(m.date)} · {m.accountName}
                {m.payee && m.categoryName && !m.transferAccount ? ` · ${m.categoryName}` : ''}
              </span>
              {m.tag && <span className="self-start rounded-full bg-stone-100 px-3 py-1 text-base ring-1 ring-stone-300">🏷️ {m.tag}</span>}
              {m.splitParts && <span className="text-stone-700">✂️ Parte de un gasto dividido en {m.splitParts}</span>}
              {m.fromBill ? (
                <span className="text-stone-700">{t('stats.fromBill')}</span>
              ) : confirmId === m.id ? (
                <span role="group" aria-label={t('stats.deleteConfirm')} className="flex flex-col gap-2 rounded-xl bg-red-50 p-3 ring-2 ring-red-700">
                  <span className="text-lg font-semibold text-red-900">
                    {t('stats.deleteConfirm')}
                    {m.transferAccount ? ` También se quita de ${m.transferAccount}.` : ''}
                    {m.splitParts ? ` Se quita el gasto completo, con sus ${m.splitParts} partes.` : ''}
                  </span>
                  <span className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => remove(m.id)} className="min-h-14 rounded-xl bg-red-800 px-3 text-lg font-bold text-white">
                      {t('stats.deleteYes')}
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} className="min-h-14 rounded-xl border-2 border-stone-400 bg-white px-3 text-lg font-semibold">
                      {t('stats.deleteNo')}
                    </button>
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmId(m.id)}
                  className="min-h-12 self-start rounded-xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold"
                >
                  🗑️ {t('stats.delete')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Barra horizontal proporcional a `value` frente a `max`, con la cantidad escrita a un lado. */
function TrendBar({ value, max, className }: { value: number; max: number; className: string }) {
  return (
    <span aria-hidden="true" className="flex items-center gap-2">
      <span className="relative block h-3 flex-1 rounded-full bg-stone-100">
        <span className={`absolute inset-y-0 left-0 rounded-full ${className}`} style={{ width: `${(value / max) * 100}%` }} />
      </span>
      <span className="w-28 shrink-0 text-right text-base tabular-nums">{formatMoney(value)}</span>
    </span>
  );
}

/** Frase de cuánto ahorraste en el mes, sin tecnicismos y sin números negativos. */
function savingsText(rate: number | null, totals: MonthTotals): string {
  if (rate === null) {
    return totals.expense > 0
      ? 'Este mes todavía no registras lo que te llega, así que lo gastado sale de lo que ya tenías. Registra tus ingresos para saber cuánto ahorras.'
      : 'Todavía no hay movimientos en este mes.';
  }
  const pct = Math.round(Math.abs(rate) * 100);
  if (rate < 0) return `Este mes gastaste ${pct} % más de lo que te llegó; la diferencia salió de lo que ya tenías.`;
  if (rate === 0) return 'Gastaste todo lo que te llegó.';
  return `Ahorraste ${pct} % de lo que te llegó.`;
}

/** Lista sencilla de totales: nombre, cuántas veces y cuánto. */
function LabelList({ title, items }: { title: string; items: LabelTotal[] }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-2xl font-bold">{title}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((i) => (
          <li key={i.label} className="flex items-baseline justify-between gap-3 rounded-2xl bg-white p-4 text-xl ring-1 ring-stone-200">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {i.label} <span className="text-lg text-stone-600">({i.count} {i.count === 1 ? 'vez' : 'veces'})</span>
            </span>
            <span className="shrink-0 font-bold">{formatMoney(i.spent)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
