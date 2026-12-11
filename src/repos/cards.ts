import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';
import { cardStatement, lastCutDate, msiBilled, type CardStatement } from '../cards/calc';
import { getAccount, type Account } from './accounts';

/**
 * Tarjetas de crédito: lo que se debe, lo que hay que pagar para no generar intereses y compras a meses
 * sin intereses (MSI). Los cálculos de fechas y montos están en `cards/calc.ts`; aquí se juntan con la base.
 */

/** Plazos de meses sin intereses que ofrecen los bancos en México. */
export const MSI_OPTIONS = [3, 6, 9, 12, 18, 24] as const;

/** Marca un gasto ya registrado en tarjeta como compra a meses sin intereses. */
export async function setMsi(db: Db, transactionId: string, months: number, now = new Date()): Promise<void> {
  if (!Number.isInteger(months) || months < 2 || months > 48) throw new Error('Meses inválidos');
  await db.run(
    `INSERT INTO msi_purchases (id, transaction_id, months, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (transaction_id) DO UPDATE SET months = excluded.months`,
    [newId(), transactionId, months, now.toISOString()],
  );
}

/** Una compra a meses con su avance: cuántas mensualidades van y cuánto falta. */
export interface MsiLine {
  transactionId: string;
  date: string;
  amount: Cents;
  months: number;
  description: string;
  paidInstallments: number;
  /** Lo que falta por cobrar de la compra. */
  pending: Cents;
  monthly: Cents;
}

/** Todo lo de una tarjeta para mostrarlo en su pantalla. */
export interface CardOverview {
  account: Account;
  /** Lo que se debe hoy (positivo). */
  debt: Cents;
  available: Cents | null;
  statement: CardStatement | null;
  msi: MsiLine[];
}

/**
 * Estado de una tarjeta de crédito: deuda, crédito disponible, pago para no generar intereses
 * y compras a meses. Sin fecha de corte o de pago solo se muestran deuda y compras.
 */
export async function cardOverview(db: Db, accountId: string, today: string): Promise<CardOverview | undefined> {
  const account = await getAccount(db, accountId);
  if (!account || account.type !== 'credit') return undefined;
  const debt = Math.max(0, -account.balance);

  const rows = await db.query<{ transactionId: string; date: string; amount: number; months: number; description: string | null }>(
    `SELECT t.id AS transactionId, t.date, -t.amount AS amount, m.months,
            COALESCE(t.payee, t.note, c.name) AS description
       FROM msi_purchases m
       JOIN transactions t ON t.id = m.transaction_id
       LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.account_id = ? AND t.amount < 0
      ORDER BY t.date DESC`,
    [accountId],
  );

  const day = account.statementDay;
  // Avance de cada compra a meses según los cortes que ya pasaron. Sin día de corte no se puede saber.
  const lastCut = day ? lastCutDate(today, day) : null;
  const msi: MsiLine[] = rows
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

  let statement: CardStatement | null = null;
  if (account.statementDay && account.paymentDay) {
    const cut = lastCutDate(today, account.statementDay);
    const [atCut] = await db.query<{ balance: number }>(
      // La deuda con la que se dio de alta la tarjeta es de su fecha de alta: si fue después del corte,
      // todavía no está en un estado de cuenta y se paga en el siguiente.
      `SELECT CASE WHEN substr(a.created_at, 1, 10) <= ? THEN a.opening_balance ELSE 0 END
              + COALESCE((SELECT SUM(amount) FROM transactions WHERE account_id = a.id AND date <= ?), 0) AS balance
         FROM accounts a WHERE a.id = ?`,
      [cut, cut, accountId],
    );
    const [paid] = await db.query<{ paid: number }>(
      'SELECT COALESCE(SUM(amount), 0) AS paid FROM transactions WHERE account_id = ? AND date > ? AND amount > 0',
      [accountId, cut],
    );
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
