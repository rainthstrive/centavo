import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { spendByCategory, type CategorySpend } from '../../repos/transactions';
import { useDb } from '../DbContext';
import { currentMonth } from '../useMonth';

/** Gasto del mes por categoría como lista con barras: legible sin saber leer gráficas. */
export function SummaryScreen() {
  const db = useDb();
  const [rows, setRows] = useState<CategorySpend[] | null>(null);

  useEffect(() => {
    spendByCategory(db, currentMonth()).then(setRows);
  }, [db]);

  const max = Math.max(1, ...(rows ?? []).map((r) => r.spent));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('summary.title')}</h1>
      {rows && rows.length === 0 && <p className="text-xl">{t('summary.empty')}</p>}
      <ul className="flex flex-col gap-4">
        {rows?.map((r) => (
          <li key={r.categoryId} className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
            <div className="flex items-baseline justify-between gap-3 text-lg">
              <span><span aria-hidden="true">{r.icon} </span>{r.name}</span>
              <span className="font-bold">{formatMoney(r.spent)}</span>
            </div>
            <div aria-hidden="true" className="mt-2 h-3 rounded-full bg-stone-200">
              <div className="h-3 rounded-full bg-emerald-700" style={{ width: `${(r.spent / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
