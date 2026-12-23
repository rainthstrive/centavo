import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { t } from '../../i18n';
import { showMoney } from '../privacy';
import { budgetOverview, setBudget, type BudgetLine } from '../../repos/budgets';
import { spendByTag, topPayees, type LabelTotal } from '../../repos/labels';
import { listAccounts, ownMoney } from '../../repos/accounts';
import { listMovements, monthlyTotals, savingsRate, type MonthTotals, type Movement } from '../../repos/transactions';
import { BigLink } from '../BigButton';
import { describeBudget, monthLabel, shortMonthLabel } from '../budgetText';
import { useDb } from '../DbContext';
import { MonthNav } from '../MonthNav';
import { dayLabel, movementAmount, movementKind, movementSubtitle, movementTitle, oneLinePerTransfer } from '../movementText';
import { useToast } from '../Toast';
import { currentMonth, today } from '../useMonth';

/** Lo que manda la pantalla de límites al regresar, para confirmarlo con un aviso breve y poder deshacer. */
type BudgetChange = { message: string; categoryId: string; previous: number | null };

/**
 * Pantalla "Mis gastos" (`#/resumen`, segunda sección del menú de abajo): cuánto entró, cuánto salió y en qué,
 * mes por mes, con los límites de cada categoría. Legible sin saber leer gráficas.
 */
export function SummaryScreen() {
  const db = useDb();
  const thisMonth = currentMonth();
  const [params, setParams] = useSearchParams();
  const requested = params.get('mes');
  const month = requested && /^\d{4}-\d{2}$/.test(requested) && requested <= thisMonth ? requested : thisMonth;
  const location = useLocation();
  const change = (location.state as { budgetChange?: BudgetChange } | null)?.budgetChange;

  const [lines, setLines] = useState<BudgetLine[] | null>(null);
  const [trend, setTrend] = useState<MonthTotals[]>([]);
  const [totals, setTotals] = useState<MonthTotals>({ month, income: 0, expense: 0 });
  const [moves, setMoves] = useState<Movement[]>([]);
  const [byTag, setByTag] = useState<LabelTotal[]>([]);
  const [byPayee, setByPayee] = useState<LabelTotal[]>([]);
  const [haveNow, setHaveNow] = useState<number | null>(null);
  /** Categoría abierta, con su límite y sus botones a la vista. */
  const [openId, setOpenId] = useState<string | null>(null);
  /** Sube cada vez que hay que volver a leer los datos (por ejemplo, después de Deshacer). */
  const [reloads, setReloads] = useState(0);
  const toast = useToast();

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
    setMoves(oneLinePerTransfer(mv));
  }

  useEffect(() => {
    load();
  }, [db, month, reloads]);

  // Si venimos de cambiar un límite, lo avisamos con Deshacer.
  useEffect(() => {
    if (change) toast({ message: change.message, onUndo: () => undoBudget(change) });
  }, [location.key]);

  /** Cambia de mes (queda en la dirección como `?mes=2026-11`). */
  function goTo(m: string) {
    setParams(m === thisMonth ? {} : { mes: m }, { replace: true });
    window.scrollTo(0, 0);
  }

  /** Regresa el límite que se acaba de cambiar a como estaba (sin límite = 0). */
  async function undoBudget(c: BudgetChange) {
    await setBudget(db, c.categoryId, thisMonth, c.previous ?? 0);
    // Quita el cambio de la navegación (para que no vuelva a ofrecer Deshacer) sin perder el mes elegido.
    setParams((p) => p, { replace: true });
    toast({ message: t('expense.undone') });
    setReloads((n) => n + 1);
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

      <MonthNav month={month} lastMonth={thisMonth} onChange={goTo} />

      <section className="flex flex-col gap-3 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-stone-200">
        <dl className="flex flex-col gap-1 text-xl">
          <div className="money-row">
            <dt>{t('stats.in')}</dt>
            <dd className="font-bold">{lines === null ? '…' : showMoney(totals.income)}</dd>
          </div>
          <div className="money-row">
            <dt>{t('stats.out')}</dt>
            <dd className="font-bold">{lines === null ? '…' : `− ${showMoney(totals.expense)}`}</dd>
          </div>
          {totals.income > 0 && (
            <div className="money-row border-t-2 border-stone-300 pt-1">
              <dt className="font-semibold">{left < 0 ? t('stats.short') : t('stats.left')}</dt>
              <dd className={`text-2xl font-bold ${left < 0 ? 'text-amber-900' : 'text-emerald-900'}`}>
                {lines === null ? '…' : showMoney(Math.abs(left))}
              </dd>
            </div>
          )}
        </dl>
        <p className="text-lg">{savingsText(rate, totals)}</p>
        {month === thisMonth && haveNow !== null && (
          <p className="text-lg">
            Hoy tienes <strong>{showMoney(haveNow)}</strong> en efectivo y bancos.
          </p>
        )}
        {totals.income === 0 && month === thisMonth && (
          <Link to="/ingreso" className="text-lg font-bold text-emerald-900 underline">{t('home.addIncome')}</Link>
        )}
      </section>


      {/* Arriba, para no tener que bajar todo el resumen para ver la lista completa. */}
      {moves.length > 0 && (
        <BigLink
          to={movementsLink(month)}
          icon="🗒️"
          label={t('movements.seeAll')}
          detail={`${moves.length} en ${monthLabel(month).toLowerCase()}`}
          detailTone="info"
        />
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold">{t('stats.byCategory')}</h2>
        {lines && visible.length === 0 && <p className="text-xl">{t('summary.empty')}</p>}
        {visible.length > 0 && (
          <ul className="flex flex-col divide-y-2 divide-stone-200 rounded-2xl bg-surface ring-1 ring-stone-200">
            {visible.map((l) => (
              <CategoryRow
                key={l.categoryId}
                line={l}
                maxSpent={maxSpent}
                month={month}
                open={openId === l.categoryId}
                onToggle={() => setOpenId(openId === l.categoryId ? null : l.categoryId)}
              />
            ))}
          </ul>
        )}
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
                aria-label={`${monthLabel(m.month)}: te llegó ${showMoney(m.income)}, gastaste ${showMoney(m.expense)}`}
                className={`grid w-full grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-3 rounded-2xl border-2 px-3 py-2 text-left ${
                  m.month === month ? 'border-emerald-800 bg-emerald-50' : 'border-stone-200 bg-surface'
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
        {/* Solo los últimos; la lista completa, con filtros y borrar, está en "Mis movimientos". */}
        <ul className="flex flex-col gap-2">
          {moves.slice(0, RECENT).map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline gap-x-3 rounded-2xl bg-surface p-4 ring-1 ring-stone-200">
              <span className="min-w-0 flex-[1_1_7em] text-lg font-semibold [overflow-wrap:anywhere]">
                <span aria-hidden="true">{movementKind(m) === 'transfer' ? '🔁' : m.icon} </span>
                {movementTitle(m)}
              </span>
              <span className={`ml-auto min-w-0 text-right text-lg font-bold tabular-nums [overflow-wrap:anywhere] ${movementKind(m) === 'income' ? 'text-emerald-900' : ''}`}>
                {movementAmount(m)}
              </span>
              <span className="basis-full text-base text-stone-700 [overflow-wrap:anywhere]">
                {dayLabel(m.date, today())} · {movementSubtitle(m)}
              </span>
            </li>
          ))}
        </ul>
        {moves.length > 0 && (
          <BigLink
            to={movementsLink(month)}
            icon="🗒️"
            label={t('movements.seeAll')}
            detail={`${moves.length} en ${monthLabel(month).toLowerCase()}`}
            detailTone="info"
          />
        )}
      </section>
    </div>
  );
}

/**
 * Una categoría en un renglón: cuánto llevas y su barra. Si te acercas al límite o te pasaste, se dice sin tener que
 * abrirla. Al tocarla se ven el límite completo y los botones para ver sus gastos o cambiarlo.
 */
function CategoryRow({ line: l, maxSpent, month, open, onToggle }: { line: BudgetLine; maxSpent: number; month: string; open: boolean; onToggle: () => void }) {
  const b = describeBudget(l);
  const fill = l.limit !== null ? Math.min(1, l.spent / l.limit) : l.spent / maxSpent;
  const alert = l.level === 'over' ? '⚠️ Te pasaste de tu límite' : l.level === 'warning' ? '⏰ Cerca de tu límite' : null;
  const detailsId = `categoria-${l.categoryId}`;
  const button = 'flex min-h-14 flex-1 items-center justify-center rounded-xl border-2 border-stone-400 bg-surface px-3 text-center text-lg font-semibold';
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={detailsId} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
        <span aria-hidden="true" className="w-8 shrink-0 text-2xl">{l.icon}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="money-row text-lg">
            <span className="font-semibold">{l.name}</span>
            <span className="font-bold tabular-nums">{showMoney(l.spent)}</span>
          </span>
          <span aria-hidden="true" className="relative block h-2 rounded-full bg-stone-200">
            <span className={`bar-grow absolute inset-y-0 left-0 rounded-full ${b?.bar ?? 'bg-emerald-700'}`} style={{ width: `${fill * 100}%` }} />
          </span>
          {alert && !open && <span className={`text-base ${b?.textClass ?? ''}`}>{alert}</span>}
        </span>
        <span aria-hidden="true" className={`shrink-0 text-lg text-stone-600 transition-transform ${open ? 'rotate-180' : ''}`}>▼</span>
      </button>
      {open && (
        <div id={detailsId} className="flex flex-col gap-3 px-4 pb-4">
          {b && <p className={`text-lg ${b.textClass}`}>{b.text}</p>}
          <div className="flex flex-wrap gap-2">
            {l.spent > 0 && <Link to={movementsLink(month, `cat=${l.categoryId}`)} className={button}>{t('movements.seeCategory')}</Link>}
            <Link to={`/presupuesto/${l.categoryId}`} className={button}>{l.limit === null ? t('budget.set') : t('budget.change')}</Link>
          </div>
        </div>
      )}
    </li>
  );
}

/** Cuántos movimientos recientes se ven en Mis gastos antes del botón a la lista completa. */
const RECENT = 3;

/** Dirección de "Mis movimientos" para un mes ('YYYY-MM'), con filtros extra (por ejemplo 'cat=…'). */
function movementsLink(month: string, extra?: string): string {
  const q = [month === currentMonth() ? null : `mes=${month}`, extra].filter(Boolean).join('&');
  return q ? `/movimientos?${q}` : '/movimientos';
}

/** Barra horizontal proporcional a `value` frente a `max`, con la cantidad escrita a un lado. */
function TrendBar({ value, max, className }: { value: number; max: number; className: string }) {
  return (
    <span aria-hidden="true" className="flex items-center gap-2">
      <span className="relative block h-3 min-w-8 flex-1 rounded-full bg-stone-100">
        <span className={`bar-grow absolute inset-y-0 left-0 rounded-full ${className}`} style={{ width: `${(value / max) * 100}%` }} />
      </span>
      <span className="min-w-0 text-right text-base tabular-nums [overflow-wrap:anywhere]">{showMoney(value)}</span>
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
          <li key={i.label} className="money-row rounded-2xl bg-surface p-4 text-xl ring-1 ring-stone-200">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {i.label} <span className="text-lg text-stone-600">({i.count} {i.count === 1 ? 'vez' : 'veces'})</span>
            </span>
            <span className="font-bold">{showMoney(i.spent)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
