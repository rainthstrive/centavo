import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';

/**
 * Movimientos: gastos, ingresos y transferencias entre cuentas. Es la tabla central de la app.
 * Convención: gastos negativos e ingresos positivos. Una transferencia son dos movimientos sin categoría
 * con el mismo `transfer_id`, así no cuentan como gasto ni ingreso.
 */

/** Datos de un gasto nuevo. */
export interface NewExpense {
  accountId: string;
  categoryId: string;
  /** Importe positivo en centavos; se guarda como salida de dinero (negativo). */
  amount: Cents;
  date: string;
  note?: string;
  /** Dónde fue: "OXXO", "Farmacia Guadalajara". */
  payee?: string | null;
  /** Etiqueta libre: "Vacaciones", "Boda de Ana". */
  tag?: string | null;
}

/** Quita espacios de sobra; vacío es null. */
export function cleanLabel(text: string | null | undefined): string | null {
  const t = (text ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return t === '' ? null : t;
}

/** Registra un gasto (se guarda en negativo) y devuelve su id para poder deshacerlo. */
export async function addExpense(db: Db, e: NewExpense, now = new Date()): Promise<string> {
  if (!Number.isSafeInteger(e.amount) || e.amount <= 0) {
    throw new Error('El importe debe ser mayor a cero');
  }
  const id = newId();
  await db.run(
    `INSERT INTO transactions (id, account_id, date, amount, category_id, note, payee, tag, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, e.accountId, e.date, -e.amount, e.categoryId, e.note ?? null, cleanLabel(e.payee), cleanLabel(e.tag), now.toISOString()],
  );
  return id;
}

/**
 * Un gasto dividido: lo que se pagó junto (un ticket) repartido en varias categorías.
 * `parts` lleva el importe positivo de cada categoría; el total es la suma.
 */
export interface NewSplitExpense {
  accountId: string;
  date: string;
  payee?: string | null;
  tag?: string | null;
  parts: { categoryId: string; amount: Cents }[];
}

/**
 * Registra un gasto dividido: un movimiento por categoría con el mismo `split_id`, todo o nada.
 * Si dos partes tienen la misma categoría se juntan. Devuelve el `split_id` para deshacer con `deleteSplit`.
 */
export async function addSplitExpense(db: Db, e: NewSplitExpense, now = new Date()): Promise<string> {
  const merged = new Map<string, Cents>();
  for (const p of e.parts) {
    if (!Number.isSafeInteger(p.amount) || p.amount <= 0) throw new Error('Cada parte debe ser mayor a cero');
    merged.set(p.categoryId, (merged.get(p.categoryId) ?? 0) + p.amount);
  }
  if (merged.size < 2) throw new Error('Para dividir hacen falta al menos dos categorías');
  const splitId = newId();
  await db.transaction(async () => {
    for (const [categoryId, amount] of merged) {
      await db.run(
        `INSERT INTO transactions (id, account_id, date, amount, category_id, payee, tag, split_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newId(), e.accountId, e.date, -amount, categoryId, cleanLabel(e.payee), cleanLabel(e.tag), splitId, now.toISOString()],
      );
    }
  });
  return splitId;
}

/** Deshace un gasto dividido completo. */
export async function deleteSplit(db: Db, splitId: string): Promise<void> {
  await db.run('DELETE FROM transactions WHERE split_id = ?', [splitId]);
}

/** Borra un movimiento y, si era compra a meses, su registro de MSI. */
export async function deleteTransaction(db: Db, id: string): Promise<void> {
  await db.transaction(async () => {
    await db.run('DELETE FROM msi_purchases WHERE transaction_id = ?', [id]);
    await db.run('DELETE FROM transactions WHERE id = ?', [id]);
  });
}

/** Total gastado en una categoría. */
export interface CategorySpend {
  categoryId: string;
  name: string;
  icon: string | null;
  spent: Cents;
}

/** Gasto del mes por categoría, de mayor a menor. `month` en formato 'YYYY-MM'. */
export function spendByCategory(db: Db, month: string): Promise<CategorySpend[]> {
  return db.query<CategorySpend>(
    `SELECT c.id AS categoryId, c.name, c.icon, -SUM(t.amount) AS spent
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
      WHERE c.kind = 'expense' AND substr(t.date, 1, 7) = ?
      GROUP BY c.id
      ORDER BY spent DESC`,
    [month],
  );
}

/** Datos de un ingreso nuevo. */
export interface NewIncome {
  accountId: string;
  categoryId: string;
  /** Importe positivo en centavos; se guarda como entrada de dinero. */
  amount: Cents;
  date: string;
  note?: string;
  payee?: string | null;
  tag?: string | null;
}

/** Registra un ingreso y devuelve su id. */
export async function addIncome(db: Db, i: NewIncome, now = new Date()): Promise<string> {
  if (!Number.isSafeInteger(i.amount) || i.amount <= 0) {
    throw new Error('El importe debe ser mayor a cero');
  }
  const id = newId();
  await db.run(
    `INSERT INTO transactions (id, account_id, date, amount, category_id, note, payee, tag, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, i.accountId, i.date, i.amount, i.categoryId, i.note ?? null, cleanLabel(i.payee), cleanLabel(i.tag), now.toISOString()],
  );
  return id;
}

/** Lo que entró y salió en un mes 'YYYY-MM'. */
export interface MonthTotals {
  month: string;
  income: Cents;
  expense: Cents;
}

/**
 * Lo que entró y salió en cada mes, del más viejo al más nuevo, incluyendo meses sin movimientos.
 * Solo cuenta movimientos con categoría de gasto o de ingreso (no traspasos entre cuentas).
 */
export async function monthlyTotals(db: Db, lastMonth: string, count: number): Promise<MonthTotals[]> {
  const months = Array.from({ length: count }, (_, i) => shiftMonth(lastMonth, i - count + 1));
  const rows = await db.query<MonthTotals>(
    `SELECT substr(t.date, 1, 7) AS month,
            COALESCE(SUM(CASE WHEN c.kind = 'income' THEN t.amount END), 0) AS income,
            COALESCE(-SUM(CASE WHEN c.kind = 'expense' THEN t.amount END), 0) AS expense
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
      WHERE t.transfer_id IS NULL AND substr(t.date, 1, 7) BETWEEN ? AND ?
      GROUP BY month`,
    [months[0]!, lastMonth],
  );
  const byMonth = new Map(rows.map((r) => [r.month, r]));
  return months.map((month) => byMonth.get(month) ?? { month, income: 0, expense: 0 });
}

/** Suma o resta meses a 'YYYY-MM'. */
export function shiftMonth(month: string, delta: number): string {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Parte del ingreso que no se gastó (0.25 = 25 %), o null si no hubo ingresos. Puede ser negativa. */
export function savingsRate(t: Pick<MonthTotals, 'income' | 'expense'>): number | null {
  if (t.income <= 0) return null;
  return (t.income - t.expense) / t.income;
}

/** Un movimiento listo para mostrarse en Mis gastos y Mis movimientos. */
export interface Movement {
  id: string;
  /** Fecha del movimiento, 'YYYY-MM-DD'. */
  date: string;
  /** En centavos: negativo si salió dinero, positivo si entró. */
  amount: Cents;
  categoryId: string | null;
  categoryName: string | null;
  icon: string | null;
  accountName: string;
  note: string | null;
  payee: string | null;
  tag: string | null;
  /** Los pagos de recibos se deshacen desde el recibo, para no dejar el recibo marcado como pagado. */
  fromBill: boolean;
  /** Si es una transferencia, el id que comparten sus dos mitades (si no, null). */
  transferId: string | null;
  /** En una transferencia, la otra cuenta (a dónde fue o de dónde vino el dinero). */
  transferAccount: string | null;
  /** Si es parte de un gasto dividido, en cuántas partes se dividió (si no, null). */
  splitParts: number | null;
}

/** Movimientos del mes, del más reciente al más viejo. */
export function listMovements(db: Db, month: string): Promise<Movement[]> {
  return db.query<Movement>(
    `SELECT t.id, t.date, t.amount, t.category_id AS categoryId, c.name AS categoryName, c.icon, a.name AS accountName, t.note, t.payee, t.tag,
            t.transfer_id AS transferId,
            EXISTS (SELECT 1 FROM bill_payments p WHERE p.transaction_id = t.id) AS fromBill,
            (SELECT oa.name FROM transactions o JOIN accounts oa ON oa.id = o.account_id
              WHERE o.transfer_id = t.transfer_id AND o.id <> t.id) AS transferAccount,
            (SELECT COUNT(*) FROM transactions s WHERE s.split_id = t.split_id) AS splitParts
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       LEFT JOIN categories c ON c.id = t.category_id
      WHERE substr(t.date, 1, 7) = ?
      ORDER BY t.date DESC, t.created_at DESC`,
    [month],
  ).then((rows) => rows.map((r) => ({ ...r, fromBill: Boolean(r.fromBill), splitParts: r.splitParts || null })));
}

/** Un movimiento completo tal como está en la tabla, para poder volver a insertarlo al deshacer. */
interface TransactionRow {
  id: string;
  account_id: string;
  date: string;
  amount: Cents;
  currency: string;
  category_id: string | null;
  payee: string | null;
  note: string | null;
  tag?: string | null;
  transfer_id: string | null;
  split_id?: string | null;
  created_at: string;
  /** Si era una compra a meses, para restaurarla igual. */
  msi_months?: number | null;
}

/**
 * Borra un movimiento y lo devuelve, para poder deshacer con `restoreTransaction`.
 * Si es una transferencia, borra también la otra mitad; si es parte de un gasto dividido, todas sus partes.
 */
export async function removeTransaction(db: Db, id: string): Promise<TransactionRow[]> {
  const select = `SELECT t.*, (SELECT months FROM msi_purchases WHERE transaction_id = t.id) AS msi_months FROM transactions t`;
  const [row] = await db.query<TransactionRow>(`${select} WHERE t.id = ?`, [id]);
  if (!row) return [];
  const rows = row.transfer_id
    ? await db.query<TransactionRow>(`${select} WHERE t.transfer_id = ?`, [row.transfer_id])
    : row.split_id
      ? await db.query<TransactionRow>(`${select} WHERE t.split_id = ?`, [row.split_id])
      : [row];
  await db.transaction(async () => {
    for (const r of rows) await deleteTransaction(db, r.id);
  });
  return rows;
}

/** Vuelve a insertar lo que devolvió `removeTransaction` (Deshacer), con los mismos ids. */
export async function restoreTransaction(db: Db, rows: TransactionRow[]): Promise<void> {
  await db.transaction(async () => {
    for (const row of rows) {
      await db.run(
        `INSERT INTO transactions (id, account_id, date, amount, currency, category_id, payee, note, tag, transfer_id, split_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [row.id, row.account_id, row.date, row.amount, row.currency, row.category_id, row.payee, row.note, row.tag ?? null, row.transfer_id, row.split_id ?? null, row.created_at],
      );
      if (row.msi_months) {
        await db.run('INSERT INTO msi_purchases (id, transaction_id, months, created_at) VALUES (?, ?, ?, ?)', [
          newId(), row.id, row.msi_months, row.created_at,
        ]);
      }
    }
  });
}

/** Datos para pasar dinero de una cuenta a otra. */
export interface NewTransfer {
  fromAccountId: string;
  toAccountId: string;
  amount: Cents;
  date: string;
  note?: string;
}

/**
 * Pasa dinero de una cuenta a otra: dos movimientos con el mismo `transfer_id`, sin categoría,
 * así no cuentan como gasto ni como ingreso en el resumen ni en los límites.
 */
export async function addTransfer(db: Db, t: NewTransfer, now = new Date()): Promise<string> {
  if (!Number.isSafeInteger(t.amount) || t.amount <= 0) throw new Error('El importe debe ser mayor a cero');
  if (t.fromAccountId === t.toAccountId) throw new Error('Elige dos cuentas distintas');
  const transferId = newId();
  const created = now.toISOString();
  await db.transaction(async () => {
    for (const [accountId, amount] of [[t.fromAccountId, -t.amount], [t.toAccountId, t.amount]] as const) {
      await db.run(
        `INSERT INTO transactions (id, account_id, date, amount, note, transfer_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [newId(), accountId, t.date, amount, t.note ?? null, transferId, created],
      );
    }
  });
  return transferId;
}

/** Deshace una transferencia completa. */
export async function deleteTransfer(db: Db, transferId: string): Promise<void> {
  await db.run('DELETE FROM transactions WHERE transfer_id = ?', [transferId]);
}
