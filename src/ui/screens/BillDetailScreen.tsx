import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { longDate } from '../../bills/reminders';
import { syncBillReminders } from '../../bills/sync';
import { t } from '../../i18n';
import { parseAmount } from '../../money/money';
import { showId, showMoney } from '../privacy';
import { useHiddenInput } from '../useHiddenInput';
import { listAccounts, type Account } from '../../repos/accounts';
import {
  archiveBill,
  billIcon,
  getBill,
  listPayments,
  payBill,
  undoPayment,
  type BillOverview,
  type BillPayment,
} from '../../repos/bills';
import { describeDue } from '../billStatus';
import { useDb } from '../DbContext';
import { useToast } from '../Toast';
import { today } from '../useMonth';
import { fitFontSize } from '../fitText';

/**
 * Pantalla de un recibo (`#/recibos/:id`): cuándo vence, "Ya lo pagué" con el importe sugerido,
 * historial de pagos en barras y quitar el recibo.
 */
export function BillDetailScreen() {
  const db = useDb();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const amountId = useId();
  const [bill, setBill] = useState<BillOverview | null | undefined>(undefined);
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [amountText, setAmountText] = useState('');
  const [amountError, setAmountError] = useState(false);
  const toast = useToast();
  const [confirmRemove, setConfirmRemove] = useState(false);

  /** Recarga el recibo y sus pagos. Con `resetAmount` sugiere el importe del último pago. */
  async function load(resetAmount: boolean) {
    const b = await getBill(db, id, today());
    setBill(b ?? null);
    setPayments(await listPayments(db, id));
    if (b && resetAmount) setAmountText(b.lastAmount ? (b.lastAmount / 100).toFixed(2) : '');
    return b;
  }

  useEffect(() => {
    load(true);
    listAccounts(db).then((list) => {
      setAccounts(list);
      setAccountId((cur) => cur ?? list[0]?.id ?? null);
    });
  }, [db, id]);

  /** Registra el pago (crea el gasto) y avanza al siguiente vencimiento; los avisos se reprograman. */
  async function pay(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    setAmountError(!amount);
    if (!amount || !bill || !accountId) return;
    const paymentId = await payBill(db, { billId: bill.id, amount, accountId: bill.accountId ?? accountId, paidDate: today() });
    const next = await load(true);
    toast({
      message: `${t('bill.paid')}: ${showMoney(amount)}. ${t('bill.next')}: ${next ? longDate(next.nextDue) : ''}`,
      onUndo: () => undo(paymentId),
      success: 'done',
    });
    await syncBillReminders(db, today());
  }

  /** Deshace un pago recién hecho: borra el gasto y el recibo vuelve a quedar pendiente. */
  async function undo(paymentId: string) {
    await undoPayment(db, paymentId);
    toast({ message: t('expense.undone') });
    await load(false);
    await syncBillReminders(db, today());
  }

  /** Quita el recibo de la lista (se archiva) y regresa a Mis recibos, que ofrece deshacer. */
  async function remove() {
    await archiveBill(db, id);
    await syncBillReminders(db, today());
    navigate('/recibos', { state: { archived: id } });
  }

  const field = useHiddenInput(amountText, (v) => {
    setAmountText(v);
    setAmountError(false);
  });

  if (bill === undefined) return null;
  if (bill === null) return <p className="text-xl">Este recibo ya no está en tu lista.</p>;

  const due = describeDue(bill.status, bill.days, bill.nextDue);
  const max = Math.max(1, ...payments.map((p) => p.amount));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="flex items-center gap-3 text-3xl font-bold">
        <span aria-hidden="true">{billIcon(bill.kind)}</span>
        {bill.name}
      </h1>
      <p className={`flex items-center gap-2 rounded-xl px-4 py-3 text-xl font-semibold ring-2 ${due.className}`}>
        <span aria-hidden="true">{due.icon}</span>
        {due.text}
      </p>
      {bill.contractNumber && <p className="text-lg text-stone-700">Servicio o contrato: {showId(bill.contractNumber)}</p>}

      <form onSubmit={pay} noValidate aria-labelledby={`${amountId}-title`} className="flex flex-col gap-4 rounded-2xl bg-surface p-4 ring-1 ring-stone-200">
        <h2 id={`${amountId}-title`} className="text-2xl font-bold">Pagar el recibo del {longDate(bill.nextDue)}</h2>
        <label htmlFor={amountId} className="text-xl font-semibold">{t('bill.amount')}</label>
        <div className="@container flex items-center gap-2 rounded-2xl border-2 border-stone-400 bg-surface px-4 focus-within:border-emerald-800">
          <span aria-hidden="true" className="shrink-0 text-3xl text-stone-600">$</span>
          <input
            id={amountId}
            inputMode="decimal"
            autoComplete="off"
            {...field}
            aria-describedby={`${amountId}-hint`}
            aria-invalid={amountError || undefined}
            className="min-h-16 w-full min-w-0 bg-transparent font-bold outline-none"
            style={{ fontSize: fitFontSize(field.value || '0', 2.25, 1.25, '2.5rem') }}
          />
        </div>
        <p id={`${amountId}-hint`} className={amountError ? 'font-semibold text-red-900' : 'text-stone-600'}>
          {amountError ? t('expense.amountError') : t('bill.amountHint')}
        </p>
        {accounts.length > 1 && !bill.accountId && (
          <label className="flex flex-col gap-2 text-xl font-semibold">
            {t('bill.account')}
            <select
              value={accountId ?? ''}
              onChange={(e) => setAccountId(e.target.value)}
              className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl font-normal"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
        )}
        <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
          {t('bill.pay')}
        </button>
      </form>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">{t('bill.history')}</h2>
        {payments.length === 0 && <p className="text-lg">{t('bill.noHistory')}</p>}
        <ul className="flex flex-col gap-3">
          {payments.map((p) => (
            <li key={p.id} className="rounded-2xl bg-surface p-4 ring-1 ring-stone-200">
              <div className="money-row text-lg">
                <span>Recibo del {longDate(p.dueDate)} {p.dueDate.slice(0, 4)}</span>
                <span className="font-bold">{showMoney(p.amount)}</span>
              </div>
              <div aria-hidden="true" className="mt-2 h-3 rounded-full bg-stone-200">
                <div className="bar-grow h-3 rounded-full bg-emerald-700" style={{ width: `${(p.amount / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 border-t-2 border-stone-200 pt-6">
        {!confirmRemove ? (
          <button
            type="button"
            onClick={() => setConfirmRemove(true)}
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold"
          >
            {t('bill.remove')}
          </button>
        ) : (
          <div role="group" aria-label={t('bill.remove')} className="flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700">
            <p className="text-xl font-semibold text-red-900">{t('bill.removeConfirm')}</p>
            <button type="button" onClick={remove} className="min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white">
              {t('bill.removeYes')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(false)}
              className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold"
            >
              {t('bill.removeNo')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
