import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';

export type AccountType = 'cash' | 'debit' | 'credit' | 'investment' | 'loan';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  openingBalance: Cents;
  balance: Cents;
  archived: boolean;
  /** Solo tarjetas de crédito. */
  statementDay: number | null;
  paymentDay: number | null;
  creditLimit: Cents | null;
}

const select = `SELECT a.id, a.name, a.type, a.currency, a.opening_balance AS openingBalance, a.archived,
                       a.statement_day AS statementDay, a.payment_due_day AS paymentDay, a.credit_limit AS creditLimit,
                       a.opening_balance + COALESCE(SUM(t.amount), 0) AS balance
                  FROM accounts a
                  LEFT JOIN transactions t ON t.account_id = a.id`;

const toAccount = (r: Account): Account => ({ ...r, archived: Boolean(r.archived) });

/** Cuentas activas con su saldo: saldo inicial más la suma de sus movimientos. */
export async function listAccounts(db: Db): Promise<Account[]> {
  const rows = await db.query<Account>(`${select} WHERE a.archived = 0 GROUP BY a.id ORDER BY a.created_at, a.rowid`);
  return rows.map(toAccount);
}

/** Lo que tienes: efectivo, banco e inversiones (sin tarjetas ni préstamos, que son deuda). */
export function ownMoney(accounts: Account[]): Cents {
  return accounts.filter((a) => a.type !== 'credit' && a.type !== 'loan').reduce((sum, a) => sum + a.balance, 0);
}

export async function getAccount(db: Db, id: string): Promise<Account | undefined> {
  const [row] = await db.query<Account>(`${select} WHERE a.id = ? GROUP BY a.id`, [id]);
  return row && toAccount(row);
}

export interface AccountInput {
  name: string;
  type: AccountType;
  /** Saldo con el que empieza. En tarjetas de crédito, lo que se debe va en negativo. */
  openingBalance: Cents;
  statementDay?: number | null;
  paymentDay?: number | null;
  creditLimit?: Cents | null;
}

function check(a: AccountInput) {
  if (!a.name.trim()) throw new Error('La cuenta necesita un nombre');
  if (!Number.isSafeInteger(a.openingBalance)) throw new Error('Saldo inválido');
  for (const d of [a.statementDay, a.paymentDay]) {
    if (d != null && (!Number.isInteger(d) || d < 1 || d > 31)) throw new Error('Día inválido');
  }
  if (a.creditLimit != null && (!Number.isSafeInteger(a.creditLimit) || a.creditLimit < 0)) throw new Error('Límite inválido');
}

/** Los datos de tarjeta solo se guardan en tarjetas de crédito. */
const cardFields = (a: AccountInput) =>
  a.type === 'credit' ? [a.statementDay ?? null, a.paymentDay ?? null, a.creditLimit ?? null] : [null, null, null];

export async function addAccount(db: Db, a: AccountInput, now = new Date()): Promise<string> {
  check(a);
  const id = newId();
  await db.run(
    `INSERT INTO accounts (id, name, type, currency, opening_balance, statement_day, payment_due_day, credit_limit, created_at)
     VALUES (?, ?, ?, 'MXN', ?, ?, ?, ?, ?)`,
    [id, a.name.trim(), a.type, a.openingBalance, ...cardFields(a), now.toISOString()],
  );
  return id;
}

export async function updateAccount(db: Db, id: string, a: AccountInput): Promise<void> {
  check(a);
  await db.run(
    'UPDATE accounts SET name = ?, type = ?, opening_balance = ?, statement_day = ?, payment_due_day = ?, credit_limit = ? WHERE id = ?',
    [a.name.trim(), a.type, a.openingBalance, ...cardFields(a), id],
  );
}

/** Oculta la cuenta sin borrar sus movimientos. Siempre debe quedar al menos una cuenta activa. */
export async function archiveAccount(db: Db, id: string): Promise<void> {
  const [row] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM accounts WHERE archived = 0 AND id <> ?', [id]);
  if ((row?.n ?? 0) === 0) throw new Error('Debe quedar al menos una cuenta');
  await db.run('UPDATE accounts SET archived = 1 WHERE id = ?', [id]);
}

export async function restoreAccount(db: Db, id: string): Promise<void> {
  await db.run('UPDATE accounts SET archived = 0 WHERE id = ?', [id]);
}
