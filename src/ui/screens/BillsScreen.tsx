import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { syncBillReminders } from '../../bills/sync';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { billIcon, listBills, restoreBill, type BillOverview } from '../../repos/bills';
import { BigLink } from '../BigButton';
import { describeDue } from '../billStatus';
import { useDb } from '../DbContext';
import { useToast } from '../Toast';
import { today } from '../useMonth';

/** Pantalla "Mis recibos" (`#/recibos`): todos los recibos del más urgente al menos urgente. */
export function BillsScreen() {
  const db = useDb();
  const location = useLocation();
  const navigate = useNavigate();
  /** Si venimos de quitar un recibo, llega su id para ofrecer Deshacer. */
  const archivedId = (location.state as { archived?: string } | null)?.archived;
  const [bills, setBills] = useState<BillOverview[] | null>(null);
  const toast = useToast();

  async function load() {
    setBills(await listBills(db, today()));
  }

  useEffect(() => {
    load();
  }, [db]);

  useEffect(() => {
    if (archivedId) toast({ message: t('bills.archived'), onUndo: () => undoArchive(archivedId) });
  }, [location.key]);

  /** Regresa el recibo que se acaba de quitar. */
  async function undoArchive(id: string) {
    await restoreBill(db, id);
    navigate('.', { replace: true, state: null });
    await load();
    await syncBillReminders(db, today());
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('bills.title')}</h1>
      {bills?.length === 0 && <p className="text-xl">{t('bills.empty')}</p>}
      <ul className="flex flex-col gap-4">
        {bills?.map((b) => {
          const due = describeDue(b.status, b.days, b.nextDue);
          return (
            <li key={b.id}>
              <Link to={`/recibos/${b.id}`} className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-surface p-4">
                <span className="flex items-center gap-3 text-2xl font-bold">
                  <span aria-hidden="true">{billIcon(b.kind)}</span>
                  {b.name}
                </span>
                <span className={`flex items-center gap-2 rounded-xl px-3 py-2 text-lg font-semibold ring-2 ${due.className}`}>
                  <span aria-hidden="true">{due.icon}</span>
                  {due.text}
                </span>
                {b.lastAmount !== null && (
                  <span className="text-lg text-stone-700">La vez pasada pagaste {formatMoney(b.lastAmount)}</span>
                )}
                <span className="text-lg font-bold text-emerald-900 underline">{t('bills.open')}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <BigLink to="/recibos/nuevo" icon="➕" label={t('bills.add')} primary={bills?.length === 0} />
    </div>
  );
}
