import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';

export interface NewExpense {
  accountId: string;
  categoryId: string;
  /** Importe positivo en centavos; se guarda como salida de dinero (negativo). */
  amount: Cents;
  date: string;
  note?: string;
}

export async function addExpense(db: Db, e: NewExpense, now = new Date()): Promise<string> {
  if (!Number.isSafeInteger(e.amount) || e.amount <= 0) {
    throw new Error('El importe debe ser mayor a cero');
  }
  const id = newId();
  await db.run(
    `INSERT INTO transactions (id, account_id, date, amount, category_id, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, e.accountId, e.date, -e.amount, e.categoryId, e.note ?? null, now.toISOString()],
  );
  return id;
}

export async function deleteTransaction(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM transactions WHERE id = ?', [id]);
}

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
