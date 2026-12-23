import { dueStatus, firstDueDate, nextDueDate, type DueStatus } from '../bills/dates';
import { newId } from '../db/id';
import type { Db } from '../db/types';
import type { Cents } from '../money/money';
import { categoryIdByBaseName } from './categories';

/**
 * Recibos de servicios (luz, agua, gas, internet, teléfono) y sus pagos.
 * Un recibo se repite cada `frequency_months` meses el día `due_day`. Cada vencimiento pagado es una fila en
 * `bill_payments` ligada al gasto que se registró; el siguiente vencimiento se calcula a partir del último pagado.
 */

/** Tipos de recibo. Definen icono, categoría y si suele ser mensual o bimestral. */
export type BillKind = 'electricity' | 'water' | 'gas' | 'internet' | 'phone' | 'other';

/** Recibos más comunes en México, con su categoría y frecuencia habituales. */
export const billPresets: { kind: BillKind; name: string; icon: string; category: string; frequencyMonths: number }[] = [
  { kind: 'electricity', name: 'Luz (CFE)', icon: '💡', category: 'Luz (CFE)', frequencyMonths: 2 },
  { kind: 'water', name: 'Agua', icon: '🚰', category: 'Agua', frequencyMonths: 1 },
  { kind: 'gas', name: 'Gas', icon: '🔥', category: 'Gas', frequencyMonths: 1 },
  { kind: 'internet', name: 'Internet', icon: '📶', category: 'Internet y teléfono', frequencyMonths: 1 },
  { kind: 'phone', name: 'Teléfono celular', icon: '📱', category: 'Internet y teléfono', frequencyMonths: 1 },
  { kind: 'other', name: 'Otro recibo', icon: '🧾', category: 'Otros gastos', frequencyMonths: 1 },
];

/** Icono del tipo de recibo, o 🧾 si no se reconoce. */
export function billIcon(kind: BillKind): string {
  return billPresets.find((p) => p.kind === kind)?.icon ?? '🧾';
}

/** Datos para dar de alta un recibo. `dueDay` es el día del mes en que vence (1 a 31). */
export interface NewBill {
  kind: BillKind;
  name: string;
  dueDay: number;
  frequencyMonths: number;
  reminderDays?: number;
  contractNumber?: string;
  accountId?: string;
}

/** Da de alta un recibo con la categoría que le toca. El primer vencimiento es este mes o el siguiente. */
export async function addBill(db: Db, b: NewBill, today: string, now = new Date()): Promise<string> {
  if (!b.name.trim()) throw new Error('El recibo necesita un nombre');
  if (!Number.isInteger(b.dueDay) || b.dueDay < 1 || b.dueDay > 31) throw new Error('Día de pago inválido');
  const preset = billPresets.find((p) => p.kind === b.kind);
  const categoryId = await categoryIdByBaseName(db, 'expense', preset?.category ?? 'Otros gastos');
  const id = newId();
  await db.run(
    `INSERT INTO bills (id, name, kind, category_id, account_id, contract_number, frequency_months,
                        due_day, first_due_date, reminder_days, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      b.name.trim(),
      b.kind,
      categoryId,
      b.accountId ?? null,
      b.contractNumber?.trim() || null,
      b.frequencyMonths,
      b.dueDay,
      firstDueDate(today, b.dueDay),
      b.reminderDays ?? 3,
      now.toISOString(),
    ],
  );
  return id;
}

/** Desactiva un recibo. Su historial y los gastos ya registrados se conservan. */
export async function archiveBill(db: Db, id: string): Promise<void> {
  await db.run('UPDATE bills SET active = 0 WHERE id = ?', [id]);
}

/** Deshace `archiveBill`. */
export async function restoreBill(db: Db, id: string): Promise<void> {
  await db.run('UPDATE bills SET active = 1 WHERE id = ?', [id]);
}

/** Un pago hecho: qué vencimiento cubrió, cuánto y cuándo se pagó. */
export interface BillPayment {
  id: string;
  dueDate: string;
  amount: Cents;
  paidDate: string;
}

/** Un recibo con su próximo vencimiento y qué tan urgente es. */
export interface BillOverview {
  id: string;
  name: string;
  kind: BillKind;
  contractNumber: string | null;
  frequencyMonths: number;
  dueDay: number;
  reminderDays: number;
  accountId: string | null;
  nextDue: string;
  status: DueStatus;
  days: number;
  /** Último importe pagado, para sugerirlo al pagar. */
  lastAmount: Cents | null;
}

/** Fila de la consulta de recibos tal como la devuelve SQLite (nombres de columna en snake_case). */
interface BillRow {
  id: string;
  name: string;
  kind: BillKind;
  contract_number: string | null;
  frequency_months: number;
  due_day: number;
  first_due_date: string;
  reminder_days: number;
  account_id: string | null;
  last_due: string | null;
  last_amount: number | null;
}

/** Recibos activos con su próximo vencimiento, ordenados del más urgente al menos urgente. */
export async function listBills(db: Db, today: string): Promise<BillOverview[]> {
  const rows = await db.query<BillRow>(
    `SELECT b.*, p.due_date AS last_due, p.amount AS last_amount
       FROM bills b
       LEFT JOIN bill_payments p ON p.bill_id = b.id
        AND p.due_date = (SELECT MAX(due_date) FROM bill_payments WHERE bill_id = b.id)
      WHERE b.active = 1`,
  );
  return rows
    .map((r) => {
      const nextDue = nextDueDate(
        { firstDueDate: r.first_due_date, frequencyMonths: r.frequency_months, dueDay: r.due_day },
        r.last_due,
      );
      return {
        id: r.id,
        name: r.name,
        kind: r.kind,
        contractNumber: r.contract_number,
        frequencyMonths: r.frequency_months,
        dueDay: r.due_day,
        reminderDays: r.reminder_days,
        accountId: r.account_id,
        nextDue,
        ...dueStatus(nextDue, today, r.reminder_days),
        lastAmount: r.last_amount,
      };
    })
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue) || a.name.localeCompare(b.name));
}

/** Un recibo activo con su estado de hoy. */
export async function getBill(db: Db, id: string, today: string): Promise<BillOverview | undefined> {
  return (await listBills(db, today)).find((b) => b.id === id);
}

/** La cuenta que se propone al pagar: con la que se pagó la última vez o, si no hay pagos, la del recibo. */
export async function suggestedBillAccount(db: Db, billId: string): Promise<string | null> {
  const [row] = await db.query<{ id: string | null }>(
    `SELECT COALESCE((SELECT t.account_id FROM bill_payments p JOIN transactions t ON t.id = p.transaction_id
                       WHERE p.bill_id = b.id ORDER BY p.due_date DESC LIMIT 1), b.account_id) AS id
       FROM bills b WHERE b.id = ?`,
    [billId],
  );
  return row?.id ?? null;
}

/** Historial de pagos del recibo, del más reciente al más viejo. */
export function listPayments(db: Db, billId: string): Promise<BillPayment[]> {
  return db.query<BillPayment>(
    `SELECT id, due_date AS dueDate, amount, paid_date AS paidDate
       FROM bill_payments WHERE bill_id = ? ORDER BY due_date DESC`,
    [billId],
  );
}

/**
 * Paga el recibo que toca: registra el gasto en su categoría y marca ese vencimiento como pagado.
 * Devuelve el id del pago para poder deshacerlo.
 */
export async function payBill(
  db: Db,
  p: { billId: string; amount: Cents; accountId: string; paidDate: string },
  now = new Date(),
): Promise<string> {
  if (!Number.isSafeInteger(p.amount) || p.amount <= 0) throw new Error('El importe debe ser mayor a cero');
  const bill = await getBill(db, p.billId, p.paidDate);
  if (!bill) throw new Error('Recibo no encontrado');
  const [cat] = await db.query<{ category_id: string | null }>('SELECT category_id FROM bills WHERE id = ?', [p.billId]);
  const paymentId = newId();
  const transactionId = newId();
  await db.transaction(async () => {
    await db.run(
      `INSERT INTO transactions (id, account_id, date, amount, category_id, payee, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [transactionId, p.accountId, p.paidDate, -p.amount, cat?.category_id ?? null, bill.name, `Recibo con vencimiento ${bill.nextDue}`, now.toISOString()],
    );
    await db.run(
      `INSERT INTO bill_payments (id, bill_id, due_date, amount, paid_date, transaction_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [paymentId, p.billId, bill.nextDue, p.amount, p.paidDate, transactionId],
    );
  });
  return paymentId;
}

/** Deshace un pago: borra el pago y su gasto, y el recibo vuelve a quedar pendiente. */
export async function undoPayment(db: Db, paymentId: string): Promise<void> {
  await db.transaction(async () => {
    const [row] = await db.query<{ transaction_id: string | null }>(
      'SELECT transaction_id FROM bill_payments WHERE id = ?',
      [paymentId],
    );
    await db.run('DELETE FROM bill_payments WHERE id = ?', [paymentId]);
    if (row?.transaction_id) await db.run('DELETE FROM transactions WHERE id = ?', [row.transaction_id]);
  });
}
