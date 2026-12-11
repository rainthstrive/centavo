import { newId } from '../db/id';
import type { Db } from '../db/types';
import { estimatedDate, homeTarget, planGoal, type GoalPlan } from '../goals/calc';
import type { Cents } from '../money/money';

export type GoalKind = 'general' | 'home';

export interface NewGoal {
  name: string;
  kind: GoalKind;
  icon?: string;
  targetDate?: string | null;
  /** Meta general: cuánto quieres juntar. */
  targetAmount?: Cents;
  /** Meta de casa. */
  homePrice?: Cents;
  downPaymentPct?: number;
  closingCostsPct?: number;
}

const toBp = (pct: number) => Math.round(pct * 100);

function validate(g: NewGoal) {
  if (!g.name.trim()) throw new Error('La meta necesita un nombre');
  if (g.kind === 'home') {
    if (!g.homePrice || g.homePrice <= 0) throw new Error('Escribe el precio de la casa');
    for (const p of [g.downPaymentPct ?? 0, g.closingCostsPct ?? 0]) {
      if (p < 0 || p > 100) throw new Error('Porcentaje inválido');
    }
  } else if (!g.targetAmount || g.targetAmount <= 0) {
    throw new Error('Escribe cuánto quieres juntar');
  }
}

export async function addGoal(db: Db, g: NewGoal, now = new Date()): Promise<string> {
  validate(g);
  const id = newId();
  await db.run(
    `INSERT INTO goals (id, name, kind, icon, target_amount, target_date, home_price, down_payment_bp, closing_costs_bp, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      g.name.trim(),
      g.kind,
      g.icon ?? (g.kind === 'home' ? '🏡' : '🎯'),
      g.kind === 'home' ? 0 : g.targetAmount!,
      g.targetDate ?? null,
      g.kind === 'home' ? g.homePrice! : null,
      g.kind === 'home' ? toBp(g.downPaymentPct ?? 0) : null,
      g.kind === 'home' ? toBp(g.closingCostsPct ?? 0) : null,
      now.toISOString(),
    ],
  );
  return id;
}

export async function updateGoal(db: Db, id: string, g: NewGoal): Promise<void> {
  validate(g);
  await db.run(
    `UPDATE goals SET name = ?, target_amount = ?, target_date = ?, home_price = ?, down_payment_bp = ?, closing_costs_bp = ?
      WHERE id = ?`,
    [
      g.name.trim(),
      g.kind === 'home' ? 0 : g.targetAmount!,
      g.targetDate ?? null,
      g.kind === 'home' ? g.homePrice! : null,
      g.kind === 'home' ? toBp(g.downPaymentPct ?? 0) : null,
      g.kind === 'home' ? toBp(g.closingCostsPct ?? 0) : null,
      id,
    ],
  );
}

/** Saldo de la subcuenta de vivienda Infonavit, capturado a mano (la app no se conecta a Infonavit). */
export async function setInfonavitBalance(db: Db, id: string, amount: Cents): Promise<void> {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Saldo inválido');
  await db.run('UPDATE goals SET infonavit_balance = ? WHERE id = ?', [amount, id]);
}

export async function archiveGoal(db: Db, id: string): Promise<void> {
  await db.run('UPDATE goals SET archived = 1 WHERE id = ?', [id]);
}

export async function restoreGoal(db: Db, id: string): Promise<void> {
  await db.run('UPDATE goals SET archived = 0 WHERE id = ?', [id]);
}

/**
 * Apartar dinero (positivo) o sacarlo (negativo). No se puede sacar más de lo apartado.
 * Devuelve el id del movimiento para poder deshacerlo.
 */
export async function contribute(db: Db, goalId: string, amount: Cents, date: string, now = new Date()): Promise<string> {
  if (!Number.isSafeInteger(amount) || amount === 0) throw new Error('El importe debe ser distinto de cero');
  if (amount < 0) {
    const [row] = await db.query<{ saved: number }>(
      'SELECT COALESCE(SUM(amount), 0) AS saved FROM goal_contributions WHERE goal_id = ?',
      [goalId],
    );
    if ((row?.saved ?? 0) + amount < 0) throw new Error('No puedes sacar más de lo que has apartado');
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

export async function undoContribution(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM goal_contributions WHERE id = ?', [id]);
}

export interface GoalOverview {
  id: string;
  name: string;
  kind: GoalKind;
  icon: string | null;
  targetDate: string | null;
  /** Lo apartado en la app. */
  contributed: Cents;
  infonavit: Cents;
  plan: GoalPlan;
  /** Promedio apartado al mes en los últimos 3 meses. */
  pacePerMonth: Cents;
  /** Fecha estimada al ritmo actual, o null si no hay ritmo. */
  estimated: string | null;
  home: null | {
    price: Cents;
    downPaymentPct: number;
    closingCostsPct: number;
    downPayment: Cents;
    closingCosts: Cents;
    loan: Cents;
  };
}

interface GoalRow {
  id: string;
  name: string;
  kind: GoalKind;
  icon: string | null;
  target_amount: number;
  target_date: string | null;
  home_price: number | null;
  down_payment_bp: number | null;
  closing_costs_bp: number | null;
  infonavit_balance: number;
  contributed: number;
  recent: number;
}

function threeMonthsBefore(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 4, d!)).toISOString().slice(0, 10);
}

export async function listGoals(db: Db, today: string, opts: { includeArchived?: boolean } = {}): Promise<GoalOverview[]> {
  const rows = await db.query<GoalRow>(
    `SELECT g.*,
            COALESCE((SELECT SUM(amount) FROM goal_contributions c WHERE c.goal_id = g.id), 0) AS contributed,
            COALESCE((SELECT SUM(amount) FROM goal_contributions c WHERE c.goal_id = g.id AND c.date > ?), 0) AS recent
       FROM goals g
      WHERE g.archived = 0 OR ? = 1
      ORDER BY g.created_at`,
    [threeMonthsBefore(today), opts.includeArchived ? 1 : 0],
  );
  return rows.map((r) => {
    const home =
      r.kind === 'home' && r.home_price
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

export async function getGoal(db: Db, id: string, today: string): Promise<GoalOverview | undefined> {
  return (await listGoals(db, today, { includeArchived: true })).find((g) => g.id === id);
}

export interface Contribution {
  id: string;
  date: string;
  amount: Cents;
}

export function listContributions(db: Db, goalId: string): Promise<Contribution[]> {
  return db.query<Contribution>(
    'SELECT id, date, amount FROM goal_contributions WHERE goal_id = ? ORDER BY date DESC, created_at DESC',
    [goalId],
  );
}
