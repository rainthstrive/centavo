import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { budgetOverview, setBudget, type BudgetLine } from '../../repos/budgets';
import { BigLink } from '../BigButton';
import { describeBudget, monthLabel } from '../budgetText';
import { useDb } from '../DbContext';
import { UndoToast } from '../UndoToast';
import { currentMonth } from '../useMonth';

type BudgetChange = { message: string; categoryId: string; previous: number | null };

/** Gasto del mes por categoría con su límite. Legible sin saber leer gráficas. */
export function SummaryScreen() {
  const db = useDb();
  const month = currentMonth();
  const location = useLocation();
  const navigate = useNavigate();
  const change = (location.state as { budgetChange?: BudgetChange } | null)?.budgetChange;
  const [lines, setLines] = useState<BudgetLine[] | null>(null);
  const [message, setMessage] = useState(change?.message ?? '');

  async function load() {
    setLines(await budgetOverview(db, month));
  }

  useEffect(() => {
    load();
  }, [db, month]);

  async function undo() {
    if (!change) return;
    await setBudget(db, change.categoryId, month, change.previous ?? 0);
    navigate('.', { replace: true, state: null });
    setMessage(t('expense.undone'));
    await load();
  }

  const visible = (lines ?? []).filter((l) => l.spent > 0 || l.limit !== null);
  const total = visible.reduce((sum, l) => sum + l.spent, 0);
  // Sin límite, la barra compara contra la categoría con más gasto; con límite, la barra llena es el límite.
  const maxSpent = Math.max(1, ...visible.map((l) => l.spent));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('summary.title')}</h1>
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-lg text-stone-700">{t('summary.total')} ({monthLabel(month)})</p>
        <p className="text-4xl font-bold">{lines === null ? '…' : formatMoney(total)}</p>
      </section>
      <UndoToast message={message} onUndo={change && message === change.message ? undo : undefined} />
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
    </div>
  );
}
