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
  accountId: string;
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
  /** En una transferencia, el id de esa otra cuenta. */
  transferAccountId: string | null;
  /** Si es parte de un gasto dividido, en cuántas partes se dividió (si no, null). */
  splitParts: number | null;
}

/** Movimientos del mes ('YYYY-MM'), o de todos los meses con null, del más reciente al más viejo. */
export function listMovements(db: Db, month: string | null): Promise<Movement[]> {
  return db.query<Movement>(
    `SELECT t.id, t.date, t.amount, t.category_id AS categoryId, c.name AS categoryName, c.icon, t.account_id AS accountId, a.name AS accountName, t.note, t.payee, t.tag,
            t.transfer_id AS transferId,
            EXISTS (SELECT 1 FROM bill_payments p WHERE p.transaction_id = t.id) AS fromBill,
            (SELECT oa.name FROM transactions o JOIN accounts oa ON oa.id = o.account_id
              WHERE o.transfer_id = t.transfer_id AND o.id <> t.id) AS transferAccount,
            (SELECT o.account_id FROM transactions o WHERE o.transfer_id = t.transfer_id AND o.id <> t.id) AS transferAccountId,
            (SELECT COUNT(*) FROM transactions s WHERE s.split_id = t.split_id) AS splitParts
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       LEFT JOIN categories c ON c.id = t.category_id
      ${month === null ? '' : 'WHERE substr(t.date, 1, 7) = ?'}
      ORDER BY t.date DESC, t.created_at DESC`,
    month === null ? [] : [month],
  ).then((rows) => rows.map((r) => ({ ...r, fromBill: Boolean(r.fromBill), splitParts: r.splitParts || null })));
}

/** Un movimiento completo tal como está en la tabla, para poder volver a insertarlo al deshacer. */
export interface TransactionRow {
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

/** Un gasto o ingreso ya registrado, con todo lo que se puede corregir. */
export interface EditableMovement {
  id: string;
  /** Si salió dinero ('expense') o entró ('income'). No cambia al editar. */
  kind: 'expense' | 'income';
  /** De qué tipo son sus categorías. Casi siempre igual a `kind`; en una devolución es 'expense' aunque entró dinero. */
  categoryKind: 'expense' | 'income';
  /** 'YYYY-MM-DD'. */
  date: string;
  accountId: string;
  payee: string | null;
  tag: string | null;
  note: string | null;
  /** Una parte por categoría, con importe positivo en centavos. Un movimiento sin dividir tiene una sola. */
  parts: { categoryId: string | null; amount: Cents }[];
  /** Si fue compra a meses sin intereses, a cuántos; si no, null. */
  msiMonths: number | null;
  /** Es el pago de un recibo: se puede corregir, pero no dividir. */
  fromBill: boolean;
}

/** Lo que la persona dejó escrito al editar. `parts` con importes positivos en centavos. */
export interface MovementChange {
  accountId: string;
  /** 'YYYY-MM-DD'. */
  date: string;
  payee?: string | null;
  tag?: string | null;
  note?: string | null;
  parts: { categoryId: string; amount: Cents }[];
  msiMonths?: number | null;
}

/** Cómo estaba un movimiento antes de editarlo, para `undoMovementUpdate`. Son datos planos: se puede guardar o pasar entre pantallas. */
export interface MovementUndo {
  before: TransactionRow[];
  /** Ids que tiene ahora (más de uno si quedó dividido). */
  ids: string[];
}

/** Las filas de un gasto o ingreso (todas sus partes si está dividido), con la principal primero. */
async function movementRows(db: Db, id: string): Promise<TransactionRow[]> {
  return db.query<TransactionRow>(
    `SELECT t.*, (SELECT months FROM msi_purchases WHERE transaction_id = t.id) AS msi_months
       FROM transactions t
      WHERE t.id = ? OR t.split_id = (SELECT split_id FROM transactions WHERE id = ?)
      ORDER BY t.rowid`,
    [id, id],
  );
}

/** Carga un gasto o ingreso para editarlo; undefined si no existe o si es dinero pasado entre cuentas. */
export async function getEditableMovement(db: Db, id: string): Promise<EditableMovement | undefined> {
  const rows = await movementRows(db, id);
  const main = rows[0];
  if (!main || main.transfer_id) return undefined;
  const [extra] = await db.query<{ categoryKind: 'expense' | 'income' | null; fromBill: number }>(
    `SELECT (SELECT kind FROM categories WHERE id = ?) AS categoryKind,
            EXISTS (SELECT 1 FROM bill_payments WHERE transaction_id = ?) AS fromBill`,
    [main.category_id, main.id],
  );
  const kind = main.amount < 0 ? 'expense' : 'income';
  return {
    id,
    kind,
    categoryKind: extra?.categoryKind ?? kind,
    date: main.date,
    accountId: main.account_id,
    payee: main.payee,
    tag: main.tag ?? null,
    note: main.note,
    parts: rows.map((r) => ({ categoryId: r.category_id, amount: Math.abs(r.amount) })),
    msiMonths: main.msi_months ?? null,
    fromBill: Boolean(extra?.fromBill),
  };
}

/**
 * Deja un movimiento exactamente como dicen `rows`: actualiza las que ya existen, agrega las que faltan y borra
 * las de `currentIds` que sobran. Se actualiza en lugar de borrar y volver a insertar porque recibos, facturas,
 * impuestos y compras a meses apuntan al id del movimiento.
 */
async function writeMovement(db: Db, rows: TransactionRow[], currentIds: string[]): Promise<void> {
  await db.transaction(async () => {
    for (const id of currentIds) {
      if (!rows.some((r) => r.id === id)) await deleteTransaction(db, id);
    }
    for (const r of rows) {
      await db.run(
        `INSERT INTO transactions (id, account_id, date, amount, currency, category_id, payee, note, tag, transfer_id, split_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET account_id = excluded.account_id, date = excluded.date, amount = excluded.amount,
           category_id = excluded.category_id, payee = excluded.payee, note = excluded.note, tag = excluded.tag, split_id = excluded.split_id`,
        [r.id, r.account_id, r.date, r.amount, r.currency, r.category_id, r.payee, r.note, r.tag ?? null, r.transfer_id, r.split_id ?? null, r.created_at],
      );
      if (r.msi_months) {
        await db.run(
          `INSERT INTO msi_purchases (id, transaction_id, months, created_at) VALUES (?, ?, ?, ?)
           ON CONFLICT (transaction_id) DO UPDATE SET months = excluded.months`,
          [newId(), r.id, r.msi_months, r.created_at],
        );
      } else {
        await db.run('DELETE FROM msi_purchases WHERE transaction_id = ?', [r.id]);
      }
      // El pago del recibo y la devolución del SAT guardan su propia copia del importe y la fecha.
      await db.run('UPDATE bill_payments SET amount = ?, paid_date = ? WHERE transaction_id = ?', [Math.abs(r.amount), r.date, r.id]);
      await db.run('UPDATE tax_years SET refund_amount = ?, refund_date = ? WHERE refund_transaction_id = ?', [Math.abs(r.amount), r.date, r.id]);
    }
  });
}

/**
 * Corrige un gasto o ingreso ya registrado, todo o nada. Con varias partes queda dividido y con una sola deja de
 * estarlo; las partes de la misma categoría se juntan. Devuelve lo necesario para `undoMovementUpdate`.
 */
export async function updateMovement(db: Db, id: string, change: MovementChange): Promise<MovementUndo> {
  const before = await movementRows(db, id);
  const main = before[0];
  if (!main) throw new Error('Ese movimiento ya no existe');
  if (main.transfer_id) throw new Error('El dinero que pasaste entre cuentas no se edita aquí');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(change.date)) throw new Error('Fecha inválida');
  const merged = new Map<string, Cents>();
  for (const p of change.parts) {
    if (!Number.isSafeInteger(p.amount) || p.amount <= 0) throw new Error('El importe debe ser mayor a cero');
    merged.set(p.categoryId, (merged.get(p.categoryId) ?? 0) + p.amount);
  }
  if (merged.size === 0) throw new Error('Falta la categoría');
  const split = merged.size > 1;
  if (split) {
    if (main.amount > 0) throw new Error('Solo se dividen los gastos');
    const [bill] = await db.query('SELECT 1 FROM bill_payments WHERE transaction_id = ?', [main.id]);
    if (bill) throw new Error('El pago de un recibo no se divide');
  }
  // Lo que no se tocó se queda idéntico: las descripciones que vienen del banco pueden ser más largas que `cleanLabel`.
  const label = (next: string | null | undefined, old: string | null) => ((next ?? '') === (old ?? '') ? old : cleanLabel(next));
  const sign = main.amount < 0 ? -1 : 1;
  const splitId = split ? (main.split_id ?? newId()) : null;
  const rows = [...merged].map(([categoryId, amount], i): TransactionRow => ({
    ...main,
    // Las partes nuevas reciben id nuevo; la principal siempre conserva el suyo.
    id: before[i]?.id ?? newId(),
    account_id: change.accountId,
    date: change.date,
    amount: sign * amount,
    category_id: categoryId,
    payee: label(change.payee, main.payee),
    tag: label(change.tag, main.tag ?? null),
    note: i === 0 ? (change.note === undefined ? main.note : change.note?.trim() || null) : (before[i]?.note ?? null),
    split_id: splitId,
    msi_months: split ? null : (change.msiMonths ?? null),
  }));
  await writeMovement(db, rows, before.map((r) => r.id));
  return { before, ids: rows.map((r) => r.id) };
}

/** Deshace `updateMovement`: el movimiento vuelve a quedar como estaba, con sus mismas partes e ids. */
export async function undoMovementUpdate(db: Db, undo: MovementUndo): Promise<void> {
  await writeMovement(db, undo.before, undo.ids);
}
