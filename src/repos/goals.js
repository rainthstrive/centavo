import { newId } from '../db/id';
import { estimatedDate, homeTarget, planGoal } from '../goals/calc';
const toBp = (pct) => Math.round(pct * 100);
function validate(g) {
    if (!g.name.trim())
        throw new Error('La meta necesita un nombre');
    if (g.kind === 'home') {
        if (!g.homePrice || g.homePrice <= 0)
            throw new Error('Escribe el precio de la casa');
        for (const p of [g.downPaymentPct ?? 0, g.closingCostsPct ?? 0]) {
            if (p < 0 || p > 100)
                throw new Error('Porcentaje inválido');
        }
    }
    else if (!g.targetAmount || g.targetAmount <= 0) {
        throw new Error('Escribe cuánto quieres juntar');
    }
}
export async function addGoal(db, g, now = new Date()) {
    validate(g);
    const id = newId();
    await db.run(`INSERT INTO goals (id, name, kind, icon, target_amount, target_date, home_price, down_payment_bp, closing_costs_bp, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        id,
        g.name.trim(),
        g.kind,
        g.icon ?? (g.kind === 'home' ? '🏡' : '🎯'),
        g.kind === 'home' ? 0 : g.targetAmount,
        g.targetDate ?? null,
        g.kind === 'home' ? g.homePrice : null,
        g.kind === 'home' ? toBp(g.downPaymentPct ?? 0) : null,
        g.kind === 'home' ? toBp(g.closingCostsPct ?? 0) : null,
        now.toISOString(),
    ]);
    return id;
}
export async function updateGoal(db, id, g) {
    validate(g);
    await db.run(`UPDATE goals SET name = ?, target_amount = ?, target_date = ?, home_price = ?, down_payment_bp = ?, closing_costs_bp = ?
      WHERE id = ?`, [
        g.name.trim(),
        g.kind === 'home' ? 0 : g.targetAmount,
        g.targetDate ?? null,
        g.kind === 'home' ? g.homePrice : null,
        g.kind === 'home' ? toBp(g.downPaymentPct ?? 0) : null,
        g.kind === 'home' ? toBp(g.closingCostsPct ?? 0) : null,
        id,
    ]);
}
/** Saldo de la subcuenta de vivienda Infonavit, capturado a mano (la app no se conecta a Infonavit). */
export async function setInfonavitBalance(db, id, amount) {
    if (!Number.isSafeInteger(amount) || amount < 0)
        throw new Error('Saldo inválido');
    await db.run('UPDATE goals SET infonavit_balance = ? WHERE id = ?', [amount, id]);
}
export async function archiveGoal(db, id) {
    await db.run('UPDATE goals SET archived = 1 WHERE id = ?', [id]);
}
export async function restoreGoal(db, id) {
    await db.run('UPDATE goals SET archived = 0 WHERE id = ?', [id]);
}
/**
 * Apartar dinero (positivo) o sacarlo (negativo). No se puede sacar más de lo apartado.
 * Devuelve el id del movimiento para poder deshacerlo.
 */
export async function contribute(db, goalId, amount, date, now = new Date()) {
    if (!Number.isSafeInteger(amount) || amount === 0)
        throw new Error('El importe debe ser distinto de cero');
    if (amount < 0) {
        const [row] = await db.query('SELECT COALESCE(SUM(amount), 0) AS saved FROM goal_contributions WHERE goal_id = ?', [goalId]);
        if ((row?.saved ?? 0) + amount < 0)
            throw new Error('No puedes sacar más de lo que has apartado');
    }
    const id = newId();
    await db.run('INSERT INTO goal_contributions (id, goal_id, date, amount, created_at) VALUES (?, ?, ?, ?, ?)', [
        id,
        goalId,
        date,
        amount,
        now.toISOString(),
    ]);
    return id;
}
export async function undoContribution(db, id) {
    await db.run('DELETE FROM goal_contributions WHERE id = ?', [id]);
}
function threeMonthsBefore(today) {
    const [y, m, d] = today.split('-').map(Number);
    return new Date(Date.UTC(y, m - 4, d)).toISOString().slice(0, 10);
}
export async function listGoals(db, today, opts = {}) {
    const rows = await db.query(`SELECT g.*,
            COALESCE((SELECT SUM(amount) FROM goal_contributions c WHERE c.goal_id = g.id), 0) AS contributed,
            COALESCE((SELECT SUM(amount) FROM goal_contributions c WHERE c.goal_id = g.id AND c.date > ?), 0) AS recent
       FROM goals g
      WHERE g.archived = 0 OR ? = 1
      ORDER BY g.created_at`, [threeMonthsBefore(today), opts.includeArchived ? 1 : 0]);
    return rows.map((r) => {
        const home = r.kind === 'home' && r.home_price
            ? (() => {
                const pcts = { downPaymentPct: (r.down_payment_bp ?? 0) / 100, closingCostsPct: (r.closing_costs_bp ?? 0) / 100 };
                return { price: r.home_price, ...pcts, ...homeTarget({ price: r.home_price, ...pcts }) };
            })()
            : null;
        const target = home ? home.downPayment + home.closingCosts : r.target_amount;
        const infonavit = r.kind === 'home' ? r.infonavit_balance : 0;
        const saved = r.contributed + infonavit;
        const plan = planGoal(saved, target, today, r.target_date);
        const pacePerMonth = Math.max(0, Math.round(r.recent / 3));
        return {
            id: r.id,
            name: r.name,
            kind: r.kind,
            icon: r.icon,
            targetDate: r.target_date,
            contributed: r.contributed,
            infonavit,
            plan,
            pacePerMonth,
            estimated: estimatedDate(today, plan.remaining, pacePerMonth),
            home: home && { price: home.price, downPaymentPct: home.downPaymentPct, closingCostsPct: home.closingCostsPct, downPayment: home.downPayment, closingCosts: home.closingCosts, loan: home.loan },
        };
    });
}
export async function getGoal(db, id, today) {
    return (await listGoals(db, today, { includeArchived: true })).find((g) => g.id === id);
}
export function listContributions(db, goalId) {
    return db.query('SELECT id, date, amount FROM goal_contributions WHERE goal_id = ? ORDER BY date DESC, created_at DESC', [goalId]);
}
