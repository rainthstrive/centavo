import type { Db } from '../db/types';
import type { Cents } from '../money/money';

/**
 * Comercios ("¿Dónde fue?") y etiquetas libres ("Vacaciones") de los movimientos.
 * Sirven para elegir con un toque lo de la última vez, sugerir la categoría y ver en qué se gasta más.
 */

/** Comercios de gastos o de ingresos. */
type Kind = 'expense' | 'income';
/** Condición SQL para quedarse solo con gastos (negativos) o ingresos (positivos). */
const sign = (kind: Kind) => (kind === 'expense' ? 't.amount < 0' : 't.amount > 0');

/** Comercios usados hace poco, para elegirlos con un toque. */
export async function recentPayees(db: Db, kind: Kind, limit = 6): Promise<string[]> {
  const rows = await db.query<{ payee: string }>(
    `SELECT t.payee FROM transactions t
      WHERE t.payee IS NOT NULL AND t.transfer_id IS NULL AND ${sign(kind)}
      GROUP BY t.payee COLLATE NOCASE
      ORDER BY MAX(t.created_at) DESC
      LIMIT ?`,
    [limit],
  );
  return rows.map((r) => r.payee);
}

/** La categoría que se usó la última vez en ese comercio, para sugerirla (si no está escondida). */
export async function lastCategoryFor(db: Db, payee: string, kind: Kind): Promise<string | null> {
  const [row] = await db.query<{ category_id: string }>(
    `SELECT t.category_id FROM transactions t
       JOIN categories c ON c.id = t.category_id AND c.archived = 0
      WHERE t.payee = ? COLLATE NOCASE AND t.category_id IS NOT NULL AND ${sign(kind)}
      ORDER BY t.date DESC, t.created_at DESC LIMIT 1`,
    [payee.trim()],
  );
  return row?.category_id ?? null;
}

/** Etiquetas usadas hace poco. */
export async function recentTags(db: Db, limit = 6): Promise<string[]> {
  const rows = await db.query<{ tag: string }>(
    `SELECT tag FROM transactions WHERE tag IS NOT NULL GROUP BY tag COLLATE NOCASE ORDER BY MAX(created_at) DESC LIMIT ?`,
    [limit],
  );
  return rows.map((r) => r.tag);
}

/** Total gastado con una etiqueta o en un comercio, y en cuántos movimientos. */
export interface LabelTotal {
  label: string;
  spent: Cents;
  count: number;
}

/** Cuánto se gastó por etiqueta en el mes. */
export function spendByTag(db: Db, month: string): Promise<LabelTotal[]> {
  return db.query<LabelTotal>(
    `SELECT tag AS label, -SUM(amount) AS spent, COUNT(*) AS count FROM transactions
      WHERE tag IS NOT NULL AND amount < 0 AND transfer_id IS NULL AND substr(date, 1, 7) = ?
      GROUP BY tag COLLATE NOCASE ORDER BY spent DESC`,
    [month],
  );
}

/** Los comercios donde más se gastó en el mes. */
export function topPayees(db: Db, month: string, limit = 5): Promise<LabelTotal[]> {
  return db.query<LabelTotal>(
    `SELECT payee AS label, -SUM(amount) AS spent, COUNT(*) AS count FROM transactions
      WHERE payee IS NOT NULL AND amount < 0 AND transfer_id IS NULL AND substr(date, 1, 7) = ?
      GROUP BY payee COLLATE NOCASE ORDER BY spent DESC LIMIT ?`,
    [month, limit],
  );
}
