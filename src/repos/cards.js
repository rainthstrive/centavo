import { newId } from '../db/id';
import { cardStatement, lastCutDate, msiBilled } from '../cards/calc';
import { getAccount } from './accounts';
export const MSI_OPTIONS = [3, 6, 9, 12, 18, 24];
/** Marca un gasto ya registrado en tarjeta como compra a meses sin intereses. */
export async function setMsi(db, transactionId, months, now = new Date()) {
    if (!Number.isInteger(months) || months < 2 || months > 48)
        throw new Error('Meses inválidos');
    await db.run(`INSERT INTO msi_purchases (id, transaction_id, months, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (transaction_id) DO UPDATE SET months = excluded.months`, [newId(), transactionId, months, now.toISOString()]);
}
/**
 * Estado de una tarjeta de crédito: deuda, crédito disponible, pago para no generar intereses
 * y compras a meses. Sin fecha de corte o de pago solo se muestran deuda y compras.
 */
export async function cardOverview(db, accountId, today) {
    const account = await getAccount(db, accountId);
    if (!account || account.type !== 'credit')
        return undefined;
    const debt = Math.max(0, -account.balance);
    const rows = await db.query(`SELECT t.id AS transactionId, t.date, -t.amount AS amount, m.months,
            COALESCE(t.payee, t.note, c.name) AS description
       FROM msi_purchases m
       JOIN transactions t ON t.id = m.transaction_id
       LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.account_id = ? AND t.amount < 0
      ORDER BY t.date DESC`, [accountId]);
    const day = account.statementDay;
    // Avance de cada compra a meses según los cortes que ya pasaron. Sin día de corte no se puede saber.
    const lastCut = day ? lastCutDate(today, day) : null;
    const msi = rows
        .map((r) => {
        const { paidInstallments, billed } = day && lastCut ? msiBilled(r, lastCut, day) : { paidInstallments: 0, billed: 0 };
        return {
            transactionId: r.transactionId,
            date: r.date,
            amount: r.amount,
            months: r.months,
            description: r.description ?? 'Compra',
            paidInstallments,
            pending: r.amount - billed,
            monthly: Math.round(r.amount / r.months),
        };
    })
        .filter((l) => l.paidInstallments < l.months);
    let statement = null;
    if (account.statementDay && account.paymentDay) {
        const cut = lastCutDate(today, account.statementDay);
        const [atCut] = await db.query(`SELECT a.opening_balance + COALESCE((SELECT SUM(amount) FROM transactions WHERE account_id = a.id AND date <= ?), 0) AS balance
         FROM accounts a WHERE a.id = ?`, [cut, accountId]);
        const [paid] = await db.query('SELECT COALESCE(SUM(amount), 0) AS paid FROM transactions WHERE account_id = ? AND date > ? AND amount > 0', [accountId, cut]);
        statement = cardStatement(today, {
            statementDay: account.statementDay,
            paymentDay: account.paymentDay,
            debtAtCut: Math.max(0, -(atCut?.balance ?? 0)),
            paidSinceCut: paid?.paid ?? 0,
            msi: rows,
        });
    }
    return {
        account,
        debt,
        available: account.creditLimit != null ? account.creditLimit - debt : null,
        statement,
        msi,
    };
}
