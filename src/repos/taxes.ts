import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';
import type { DeductionInput, DeductionKind, SalaryInput } from '../tax/calc';
import type { TuitionLevel } from '../tax/tables';
import { addIncome } from './transactions';

/**
 * Impuestos de asalariados: lo de la constancia de sueldos de cada año, la declaración anual presentada,
 * la devolución del SAT y las deducciones personales (médicos, colegiaturas, PPR…). El cálculo del ISR está
 * en `tax/calc.ts`; aquí solo se guarda y se lee.
 */

/** Todo lo de un ejercicio fiscal (año): constancia, declaración y devolución. */
export interface TaxYearRecord extends SalaryInput {
  year: number;
  filedDate: string | null;
  filedBalance: Cents | null;
  refundStatus: 'none' | 'waiting' | 'paid' | 'rejected';
  refundDate: string | null;
  refundAmount: Cents | null;
}

/** Datos de un año; si nunca se capturó nada, devuelve todo en cero. */
export async function getTaxYear(db: Db, year: number): Promise<TaxYearRecord> {
  const [r] = await db.query<Record<string, never>>('SELECT * FROM tax_years WHERE year = ?', [year]);
  if (!r) {
    return {
      year, taxable: 0, exempt: 0, withheld: 0, multipleEmployers: false, leftJob: false,
      filedDate: null, filedBalance: null, refundStatus: 'none', refundDate: null, refundAmount: null,
    };
  }
  const row = r as Record<string, string | number | null>;
  return {
    year,
    taxable: row.taxable_income as number,
    exempt: row.exempt_income as number,
    withheld: row.isr_withheld as number,
    multipleEmployers: Boolean(row.multiple_employers),
    leftJob: Boolean(row.left_job),
    filedDate: row.filed_date as string | null,
    filedBalance: row.filed_balance as number | null,
    refundStatus: row.refund_status as TaxYearRecord['refundStatus'],
    refundDate: row.refund_date as string | null,
    refundAmount: row.refund_amount as number | null,
  };
}

/** Crea la fila del año si todavía no existe, para poder actualizarla. */
async function ensureYear(db: Db, year: number) {
  await db.run('INSERT INTO tax_years (year) VALUES (?) ON CONFLICT (year) DO NOTHING', [year]);
}

/** Guarda lo de la constancia de sueldos y retenciones del año. */
export async function saveSalary(db: Db, year: number, s: SalaryInput): Promise<void> {
  for (const v of [s.taxable, s.exempt, s.withheld]) {
    if (!Number.isSafeInteger(v) || v < 0) throw new Error('Importe inválido');
  }
  await ensureYear(db, year);
  await db.run(
    `UPDATE tax_years SET taxable_income = ?, exempt_income = ?, isr_withheld = ?, multiple_employers = ?, left_job = ?
      WHERE year = ?`,
    [s.taxable, s.exempt, s.withheld, s.multipleEmployers ? 1 : 0, s.leftJob ? 1 : 0, year],
  );
}

/** Registra que ya se presentó la declaración. `balance` positivo es saldo a favor pedido en devolución. */
export async function markFiled(db: Db, year: number, date: string, balance: Cents): Promise<void> {
  await ensureYear(db, year);
  await db.run(
    `UPDATE tax_years SET filed_date = ?, filed_balance = ?, refund_status = ?, refund_date = NULL, refund_amount = NULL
      WHERE year = ?`,
    [date, balance, balance > 0 ? 'waiting' : 'none', year],
  );
}

/** Deshace "ya la presenté". */
export async function unmarkFiled(db: Db, year: number): Promise<void> {
  await db.run(
    `UPDATE tax_years SET filed_date = NULL, filed_balance = NULL, refund_status = 'none', refund_date = NULL, refund_amount = NULL
      WHERE year = ?`,
    [year],
  );
}

/** El SAT depositó la devolución: se registra como ingreso en la cuenta elegida. */
export async function markRefundPaid(db: Db, year: number, p: { amount: Cents; date: string; accountId: string }): Promise<void> {
  await db.transaction(async () => {
    const [cat] = await db.query<{ id: string }>("SELECT id FROM categories WHERE kind = 'income' AND name = 'Otros ingresos' LIMIT 1");
    const [anyIncome] = await db.query<{ id: string }>("SELECT id FROM categories WHERE kind = 'income' ORDER BY sort_order LIMIT 1");
    const categoryId = cat?.id ?? anyIncome?.id;
    if (!categoryId) throw new Error('No hay categorías de ingreso');
    const txId = await addIncome(db, { accountId: p.accountId, categoryId, amount: p.amount, date: p.date, note: `Devolución de impuestos ${year}` });
    await db.run('UPDATE transactions SET payee = ? WHERE id = ?', [`Devolución SAT ${year}`, txId]);
    await db.run(
      `UPDATE tax_years SET refund_status = 'paid', refund_date = ?, refund_amount = ?, refund_transaction_id = ? WHERE year = ?`,
      [p.date, p.amount, txId, year],
    );
  });
}

/** El SAT rechazó la devolución. */
export async function markRefundRejected(db: Db, year: number): Promise<void> {
  await db.run(`UPDATE tax_years SET refund_status = 'rejected' WHERE year = ?`, [year]);
}

/** Deshace "ya me depositaron" o "me la rechazaron": vuelve a "en espera" y quita el ingreso registrado. */
export async function undoRefund(db: Db, year: number): Promise<void> {
  await db.transaction(async () => {
    const [row] = await db.query<{ refund_transaction_id: string | null }>('SELECT refund_transaction_id FROM tax_years WHERE year = ?', [year]);
    await db.run(
      `UPDATE tax_years SET refund_status = 'waiting', refund_date = NULL, refund_amount = NULL, refund_transaction_id = NULL WHERE year = ?`,
      [year],
    );
    if (row?.refund_transaction_id) await db.run('DELETE FROM transactions WHERE id = ?', [row.refund_transaction_id]);
  });
}

/** Una deducción guardada. */
export interface Deduction extends DeductionInput {
  id: string;
  year: number;
  date: string;
  description: string | null;
}

/**
 * Datos de una deducción. `student` y `level` solo aplican a colegiaturas; `paidCash` a gastos médicos,
 * que no son deducibles si se pagaron en efectivo.
 */
export interface NewDeduction {
  kind: DeductionKind;
  amount: Cents;
  date: string;
  description?: string;
  paidCash?: boolean;
  student?: string;
  level?: TuitionLevel;
}

/** Registra una deducción y devuelve su id. */
export async function addDeduction(db: Db, d: NewDeduction, now = new Date()): Promise<string> {
  if (!Number.isSafeInteger(d.amount) || d.amount <= 0) throw new Error('El importe debe ser mayor a cero');
  const id = newId();
  await db.run(
    `INSERT INTO tax_deductions (id, year, kind, date, amount, description, paid_cash, student, level, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, Number(d.date.slice(0, 4)), d.kind, d.date, d.amount, d.description?.trim() || null,
      d.paidCash ? 1 : 0, d.student?.trim() || null, d.level ?? null, now.toISOString(),
    ],
  );
  return id;
}

/** Borra una deducción. */
export async function deleteDeduction(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM tax_deductions WHERE id = ?', [id]);
}

/** Deducciones del año, de la más reciente a la más vieja. */
export async function listDeductions(db: Db, year: number): Promise<Deduction[]> {
  const rows = await db.query<Omit<Deduction, 'paidCash'> & { paidCash: number }>(
    `SELECT id, year, kind, date, amount, description, paid_cash AS paidCash, student, level
       FROM tax_deductions WHERE year = ? ORDER BY date DESC, created_at DESC`,
    [year],
  );
  return rows.map((r) => ({ ...r, paidCash: Boolean(r.paidCash) }));
}

/**
 * Lo que pasaste en el año a tus cuentas de PPR o Afore con "Pasar dinero" (sin contar lo que sacaste).
 * Sirve para recordar anotarlo como deducción: la app no lo hace sola porque en la Afore solo es deducible
 * la aportación complementaria de retiro, y eso lo sabe la persona, no la app.
 */
export async function retirementTransfers(db: Db, year: number): Promise<Cents> {
  const [row] = await db.query<{ total: number | null }>(
    `SELECT SUM(t.amount) AS total FROM transactions t JOIN accounts a ON a.id = t.account_id
      WHERE a.type = 'investment' AND a.investment_kind IN ('ppr', 'afore') AND t.transfer_id IS NOT NULL
        AND t.amount > 0 AND substr(t.date, 1, 4) = ?`,
    [String(year)],
  );
  return row?.total ?? 0;
}
