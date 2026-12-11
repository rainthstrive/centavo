import { newId } from '../db/id';
/** Porcentaje del límite a partir del cual avisamos que se está acercando. */
export const WARNING_RATIO = 0.8;
/**
 * Pone o cambia el límite mensual de una categoría a partir de `month` ('YYYY-MM').
 * Se repite los meses siguientes. Un límite de 0 equivale a no tener límite.
 */
export async function setBudget(db, categoryId, month, amount, now = new Date()) {
    if (!Number.isSafeInteger(amount) || amount < 0)
        throw new Error('Límite inválido');
    await db.run(`INSERT INTO budgets (id, category_id, start_month, amount, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (category_id, start_month) DO UPDATE SET amount = excluded.amount`, [newId(), categoryId, month, amount, now.toISOString()]);
}
export function removeBudget(db, categoryId, month) {
    return setBudget(db, categoryId, month, 0);
}
export function budgetLevel(spent, limit) {
    if (!limit)
        return 'none';
    if (spent > limit)
        return 'over';
    if (spent >= limit * WARNING_RATIO)
        return 'warning';
    return 'ok';
}
/**
 * Todas las categorías de gasto con lo gastado en el mes y su límite vigente.
 * Orden: primero las que se pasaron, luego las que se acercan, luego por gasto.
 */
export async function budgetOverview(db, month) {
    const rows = await db.query(`SELECT c.id AS categoryId, c.name, c.icon,
            COALESCE((SELECT -SUM(t.amount) FROM transactions t
                       WHERE t.category_id = c.id AND substr(t.date, 1, 7) = ?), 0) AS spent,
            (SELECT b.amount FROM budgets b
              WHERE b.category_id = c.id AND b.start_month <= ?
              ORDER BY b.start_month DESC LIMIT 1) AS lim
       FROM categories c
      WHERE c.kind = 'expense'
      ORDER BY c.sort_order, c.name`, [month, month]);
    const rank = { over: 0, warning: 1, ok: 2, none: 3 };
    return rows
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
export async function budgetFor(db, categoryId, month) {
    return (await budgetOverview(db, month)).find((l) => l.categoryId === categoryId);
}
