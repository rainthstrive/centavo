import type { Db } from '../db/types';
import type { Cents } from '../money/money';

export type AccountType = 'cash' | 'debit' | 'credit' | 'investment' | 'loan';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  balance: Cents;
}

/** Cuentas activas con su saldo: saldo inicial más la suma de sus movimientos. */
export function listAccounts(db: Db): Promise<Account[]> {
  return db.query<Account>(
    `SELECT a.id, a.name, a.type, a.currency,
            a.opening_balance + COALESCE(SUM(t.amount), 0) AS balance
       FROM accounts a
       LEFT JOIN transactions t ON t.account_id = a.id
      WHERE a.archived = 0
      GROUP BY a.id
      ORDER BY a.created_at`,
  );
}
