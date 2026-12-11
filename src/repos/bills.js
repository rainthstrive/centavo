import { dueStatus, firstDueDate, nextDueDate } from '../bills/dates';
import { newId } from '../db/id';
/** Recibos más comunes en México, con su categoría y frecuencia habituales. */
export const billPresets = [
    { kind: 'electricity', name: 'Luz (CFE)', icon: '💡', category: 'Luz (CFE)', frequencyMonths: 2 },
    { kind: 'water', name: 'Agua', icon: '🚰', category: 'Agua', frequencyMonths: 1 },
    { kind: 'gas', name: 'Gas', icon: '🔥', category: 'Gas', frequencyMonths: 1 },
    { kind: 'internet', name: 'Internet', icon: '📶', category: 'Internet y teléfono', frequencyMonths: 1 },
    { kind: 'phone', name: 'Teléfono celular', icon: '📱', category: 'Internet y teléfono', frequencyMonths: 1 },
    { kind: 'other', name: 'Otro recibo', icon: '🧾', category: 'Otros gastos', frequencyMonths: 1 },
];
export function billIcon(kind) {
    return billPresets.find((p) => p.kind === kind)?.icon ?? '🧾';
}
export async function addBill(db, b, today, now = new Date()) {
    if (!b.name.trim())
        throw new Error('El recibo necesita un nombre');
    if (!Number.isInteger(b.dueDay) || b.dueDay < 1 || b.dueDay > 31)
        throw new Error('Día de pago inválido');
    const preset = billPresets.find((p) => p.kind === b.kind);
    const [category] = await db.query('SELECT id FROM categories WHERE name = ? LIMIT 1', [
        preset?.category ?? 'Otros gastos',
    ]);
    const id = newId();
    await db.run(`INSERT INTO bills (id, name, kind, category_id, account_id, contract_number, frequency_months,
                        due_day, first_due_date, reminder_days, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        id,
        b.name.trim(),
        b.kind,
        category?.id ?? null,
        b.accountId ?? null,
        b.contractNumber?.trim() || null,
        b.frequencyMonths,
        b.dueDay,
        firstDueDate(today, b.dueDay),
        b.reminderDays ?? 3,
        now.toISOString(),
    ]);
    return id;
}
/** Desactiva un recibo. Su historial y los gastos ya registrados se conservan. */
export async function archiveBill(db, id) {
    await db.run('UPDATE bills SET active = 0 WHERE id = ?', [id]);
}
export async function restoreBill(db, id) {
    await db.run('UPDATE bills SET active = 1 WHERE id = ?', [id]);
}
/** Recibos activos con su próximo vencimiento, ordenados del más urgente al menos urgente. */
export async function listBills(db, today) {
    const rows = await db.query(`SELECT b.*, p.due_date AS last_due, p.amount AS last_amount
       FROM bills b
       LEFT JOIN bill_payments p ON p.bill_id = b.id
        AND p.due_date = (SELECT MAX(due_date) FROM bill_payments WHERE bill_id = b.id)
      WHERE b.active = 1`);
    return rows
        .map((r) => {
        const nextDue = nextDueDate({ firstDueDate: r.first_due_date, frequencyMonths: r.frequency_months, dueDay: r.due_day }, r.last_due);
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
export async function getBill(db, id, today) {
    return (await listBills(db, today)).find((b) => b.id === id);
}
export function listPayments(db, billId) {
    return db.query(`SELECT id, due_date AS dueDate, amount, paid_date AS paidDate
       FROM bill_payments WHERE bill_id = ? ORDER BY due_date DESC`, [billId]);
}
/**
 * Paga el recibo que toca: registra el gasto en su categoría y marca ese vencimiento como pagado.
 * Devuelve el id del pago para poder deshacerlo.
 */
export async function payBill(db, p, now = new Date()) {
    if (!Number.isSafeInteger(p.amount) || p.amount <= 0)
        throw new Error('El importe debe ser mayor a cero');
    const bill = await getBill(db, p.billId, p.paidDate);
    if (!bill)
        throw new Error('Recibo no encontrado');
    const [cat] = await db.query('SELECT category_id FROM bills WHERE id = ?', [p.billId]);
    const paymentId = newId();
    const transactionId = newId();
    await db.transaction(async () => {
        await db.run(`INSERT INTO transactions (id, account_id, date, amount, category_id, payee, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [transactionId, p.accountId, p.paidDate, -p.amount, cat?.category_id ?? null, bill.name, `Recibo con vencimiento ${bill.nextDue}`, now.toISOString()]);
        await db.run(`INSERT INTO bill_payments (id, bill_id, due_date, amount, paid_date, transaction_id)
       VALUES (?, ?, ?, ?, ?, ?)`, [paymentId, p.billId, bill.nextDue, p.amount, p.paidDate, transactionId]);
    });
    return paymentId;
}
/** Deshace un pago: borra el pago y su gasto, y el recibo vuelve a quedar pendiente. */
export async function undoPayment(db, paymentId) {
    await db.transaction(async () => {
        const [row] = await db.query('SELECT transaction_id FROM bill_payments WHERE id = ?', [paymentId]);
        await db.run('DELETE FROM bill_payments WHERE id = ?', [paymentId]);
        if (row?.transaction_id)
            await db.run('DELETE FROM transactions WHERE id = ?', [row.transaction_id]);
    });
}
