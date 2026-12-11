import { newId } from '../db/id';
import { addIncome } from './transactions';
export async function getTaxYear(db, year) {
    const [r] = await db.query('SELECT * FROM tax_years WHERE year = ?', [year]);
    if (!r) {
        return {
            year, taxable: 0, exempt: 0, withheld: 0, multipleEmployers: false, leftJob: false,
            filedDate: null, filedBalance: null, refundStatus: 'none', refundDate: null, refundAmount: null,
        };
    }
    const row = r;
    return {
        year,
        taxable: row.taxable_income,
        exempt: row.exempt_income,
        withheld: row.isr_withheld,
        multipleEmployers: Boolean(row.multiple_employers),
        leftJob: Boolean(row.left_job),
        filedDate: row.filed_date,
        filedBalance: row.filed_balance,
        refundStatus: row.refund_status,
        refundDate: row.refund_date,
        refundAmount: row.refund_amount,
    };
}
async function ensureYear(db, year) {
    await db.run('INSERT INTO tax_years (year) VALUES (?) ON CONFLICT (year) DO NOTHING', [year]);
}
export async function saveSalary(db, year, s) {
    for (const v of [s.taxable, s.exempt, s.withheld]) {
        if (!Number.isSafeInteger(v) || v < 0)
            throw new Error('Importe inválido');
    }
    await ensureYear(db, year);
    await db.run(`UPDATE tax_years SET taxable_income = ?, exempt_income = ?, isr_withheld = ?, multiple_employers = ?, left_job = ?
      WHERE year = ?`, [s.taxable, s.exempt, s.withheld, s.multipleEmployers ? 1 : 0, s.leftJob ? 1 : 0, year]);
}
/** Registra que ya se presentó la declaración. `balance` positivo es saldo a favor pedido en devolución. */
export async function markFiled(db, year, date, balance) {
    await ensureYear(db, year);
    await db.run(`UPDATE tax_years SET filed_date = ?, filed_balance = ?, refund_status = ?, refund_date = NULL, refund_amount = NULL
      WHERE year = ?`, [date, balance, balance > 0 ? 'waiting' : 'none', year]);
}
export async function unmarkFiled(db, year) {
    await db.run(`UPDATE tax_years SET filed_date = NULL, filed_balance = NULL, refund_status = 'none', refund_date = NULL, refund_amount = NULL
      WHERE year = ?`, [year]);
}
/** El SAT depositó la devolución: se registra como ingreso en la cuenta elegida. */
export async function markRefundPaid(db, year, p) {
    await db.transaction(async () => {
        const [cat] = await db.query("SELECT id FROM categories WHERE kind = 'income' AND name = 'Otros ingresos' LIMIT 1");
        const [anyIncome] = await db.query("SELECT id FROM categories WHERE kind = 'income' ORDER BY sort_order LIMIT 1");
        const categoryId = cat?.id ?? anyIncome?.id;
        if (!categoryId)
            throw new Error('No hay categorías de ingreso');
        const txId = await addIncome(db, { accountId: p.accountId, categoryId, amount: p.amount, date: p.date, note: `Devolución de impuestos ${year}` });
        await db.run('UPDATE transactions SET payee = ? WHERE id = ?', [`Devolución SAT ${year}`, txId]);
        await db.run(`UPDATE tax_years SET refund_status = 'paid', refund_date = ?, refund_amount = ?, refund_transaction_id = ? WHERE year = ?`, [p.date, p.amount, txId, year]);
    });
}
export async function markRefundRejected(db, year) {
    await db.run(`UPDATE tax_years SET refund_status = 'rejected' WHERE year = ?`, [year]);
}
/** Deshace "ya me depositaron" o "me la rechazaron": vuelve a "en espera" y quita el ingreso registrado. */
export async function undoRefund(db, year) {
    await db.transaction(async () => {
        const [row] = await db.query('SELECT refund_transaction_id FROM tax_years WHERE year = ?', [year]);
        await db.run(`UPDATE tax_years SET refund_status = 'waiting', refund_date = NULL, refund_amount = NULL, refund_transaction_id = NULL WHERE year = ?`, [year]);
        if (row?.refund_transaction_id)
            await db.run('DELETE FROM transactions WHERE id = ?', [row.refund_transaction_id]);
    });
}
export async function addDeduction(db, d, now = new Date()) {
    if (!Number.isSafeInteger(d.amount) || d.amount <= 0)
        throw new Error('El importe debe ser mayor a cero');
    const id = newId();
    await db.run(`INSERT INTO tax_deductions (id, year, kind, date, amount, description, paid_cash, student, level, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        id, Number(d.date.slice(0, 4)), d.kind, d.date, d.amount, d.description?.trim() || null,
        d.paidCash ? 1 : 0, d.student?.trim() || null, d.level ?? null, now.toISOString(),
    ]);
    return id;
}
export async function deleteDeduction(db, id) {
    await db.run('DELETE FROM tax_deductions WHERE id = ?', [id]);
}
export async function listDeductions(db, year) {
    const rows = await db.query(`SELECT id, year, kind, date, amount, description, paid_cash AS paidCash, student, level
       FROM tax_deductions WHERE year = ? ORDER BY date DESC, created_at DESC`, [year]);
    return rows.map((r) => ({ ...r, paidCash: Boolean(r.paidCash) }));
}
