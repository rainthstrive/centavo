import { newId } from '../db/id';
import type { Db } from '../db/types';
import type { Cents } from '../money/money';

/**
 * Límites de gasto mensuales por categoría.
 * Un límite vale desde `start_month` hasta que se cambia; cambiarlo agrega una fila nueva, así los meses
 * pasados conservan el límite que tenían.
 */

/** Porcentaje del límite a partir del cual avisamos que se está acercando. */
export const WARNING_RATIO = 0.8;

/**
 * Pone o cambia el límite mensual de una categoría a partir de `month` ('YYYY-MM').
 * Se repite los meses siguientes. Un límite de 0 equivale a no tener límite.
 */
export async function setBudget(db: Db, categoryId: string, month: string, amount: Cents, now = new Date()): Promise<void> {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Límite inválido');
  await db.run(
    `INSERT INTO budgets (id, category_id, start_month, amount, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (category_id, start_month) DO UPDATE SET amount = excluded.amount`,
    [newId(), categoryId, month, amount, now.toISOString()],
  );
}

/** Quita el límite desde `month` (guardándolo como 0); los meses anteriores no cambian. */
export function removeBudget(db: Db, categoryId: string, month: string): Promise<void> {
  return setBudget(db, categoryId, month, 0);
}

/** Qué tan cerca del límite: sin límite, bien, cerca (80 %) o pasado. */
export type BudgetLevel = 'none' | 'ok' | 'warning' | 'over';

/** Una categoría en un mes: lo gastado, su límite y qué tan cerca está. */
export interface BudgetLine {
  categoryId: string;
  name: string;
  icon: string | null;
  /** Límite del mes en centavos, o null si la categoría no tiene. */
  limit: Cents | null;
  spent: Cents;
  /** Lo que queda (negativo si ya se pasó). Null sin límite. */
  remaining: Cents | null;
  /** Proporción gastada del límite (0.85 = 85 %). Null sin límite. */
  ratio: number | null;
  level: BudgetLevel;
}

/** Nivel según lo gastado y el límite (null = sin límite). */
export function budgetLevel(spent: Cents, limit: Cents | null): BudgetLevel {
  if (!limit) return 'none';
  if (spent > limit) return 'over';
  if (spent >= limit * WARNING_RATIO) return 'warning';
  return 'ok';
}

/**
 * Todas las categorías de gasto con lo gastado en el mes y su límite vigente.
 * Orden: primero las que se pasaron, luego las que se acercan, luego por gasto.
 */
export async function budgetOverview(db: Db, month: string): Promise<BudgetLine[]> {
  const rows = await db.query<{ categoryId: string; name: string; icon: string | null; archived: number; spent: number; lim: number | null }>(
    `SELECT c.id AS categoryId, c.name, c.icon, c.archived,
            COALESCE((SELECT -SUM(t.amount) FROM transactions t
                       WHERE t.category_id = c.id AND substr(t.date, 1, 7) = ?), 0) AS spent,
            (SELECT b.amount FROM budgets b
              WHERE b.category_id = c.id AND b.start_month <= ?
              ORDER BY b.start_month DESC LIMIT 1) AS lim
       FROM categories c
      WHERE c.kind = 'expense'
      ORDER BY c.sort_order, c.name`,
    [month, month],
  );
  const rank: Record<BudgetLevel, number> = { over: 0, warning: 1, ok: 2, none: 3 };
  return rows
    // Una escondida solo aparece si en este mes tiene gasto o límite: así los totales siguen cuadrando.
    .filter((r) => !r.archived || r.spent !== 0 || !!r.lim)
    .map((r) => {
      const limit = r.lim ? r.lim : null;
      return {
        categoryId: r.categoryId,
        name: r.name,
        icon: r.icon,
        limit,
        spent: r.spent,
        remaining: limit === null ? null : limit - r.spent,
        ratio: limit === null ? null : r.spent / limit,
        level: budgetLevel(r.spent, limit),
      };
    })
    .sort((a, b) => rank[a.level] - rank[b.level] || b.spent - a.spent);
}

/** Línea de una sola categoría; se usa al guardar un gasto para avisar si se acerca al límite. */
export async function budgetFor(db: Db, categoryId: string, month: string): Promise<BudgetLine | undefined> {
  return (await budgetOverview(db, month)).find((l) => l.categoryId === categoryId);
}
