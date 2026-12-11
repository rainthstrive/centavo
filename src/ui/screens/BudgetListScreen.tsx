import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { budgetOverview, type BudgetLine } from '../../repos/budgets';
import { useDb } from '../DbContext';
import { currentMonth } from '../useMonth';

/** Pantalla "Límites de gasto" (`#/presupuesto`): todas las categorías con su límite, para elegir cuál cambiar. */
export function BudgetListScreen() {
  const db = useDb();
  const [lines, setLines] = useState<BudgetLine[]>([]);

  useEffect(() => {
    // Orden fijo de categorías (no por urgencia) para que sea fácil encontrar cada una.
    budgetOverview(db, currentMonth()).then((l) => setLines([...l].sort((a, b) => a.name.localeCompare(b.name, 'es'))));
  }, [db]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('budget.listTitle')}</h1>
      <p className="text-xl">{t('budget.listIntro')}</p>
      <ul className="flex flex-col gap-3">
        {lines.map((l) => (
          <li key={l.categoryId}>
            <Link
              to={`/presupuesto/${l.categoryId}`}
              className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border-2 border-stone-300 bg-white px-4 py-3 text-xl"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]"><span aria-hidden="true">{l.icon} </span>{l.name}</span>
              <span className={l.limit === null ? 'text-stone-600' : 'font-bold'}>
                {l.limit === null ? t('budget.none') : `${formatMoney(l.limit)} al mes`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
