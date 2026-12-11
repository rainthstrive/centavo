import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { spendByCategory } from '../../repos/transactions';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { currentMonth } from '../useMonth';

export function HomeScreen() {
  const db = useDb();
  const [spent, setSpent] = useState<number | null>(null);

  useEffect(() => {
    spendByCategory(db, currentMonth()).then((rows) => setSpent(rows.reduce((sum, r) => sum + r.spent, 0)));
  }, [db]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('home.title')}</h1>
      <section aria-live="polite" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-lg text-stone-700">{t('home.spentThisMonth')}</p>
        <p className="text-4xl font-bold">{spent === null ? '…' : formatMoney(spent)}</p>
      </section>
      <div className="flex flex-col gap-4">
        <BigLink to="/gasto" icon="➕" label={t('home.addExpense')} primary />
        <BigLink to="/recibos" icon="🧾" label={t('home.bills')} />
        <BigLink to="/metas" icon="🎯" label={t('home.goals')} />
        <BigLink to="/resumen" icon="📊" label={t('home.summary')} />
      </div>
    </div>
  );
}
