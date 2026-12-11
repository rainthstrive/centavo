import { newId } from '../db/id';
import type { Db } from '../db/types';
import { estimatedDate, homeTarget, planGoal, type GoalPlan } from '../goals/calc';
import type { Cents } from '../money/money';
import type { InvestmentKind } from './accounts';
import { getAccount } from './accounts';
import { isLocked, listInvestments } from './investments';

/**
 * Metas de ahorro, incluida la de comprar casa.
 * Lo apartado vive en `goal_contributions` y no mueve dinero entre cuentas: es una "alcancía" de la app.
 * La meta de casa calcula cuánto juntar (enganche + escrituración) a partir del precio y suma el saldo de
 * Infonavit. Una meta también puede tener inversiones ligadas (`goal_investments`): lo que valen hoy cuenta como
 * parte de lo que llevas. Los cálculos puros están en `goals/calc.ts`.
 */

/** `general` (juntar una cantidad) o `home` (comprar casa, con enganche y escrituración). */
export type GoalKind = 'general' | 'home';

/** Datos para crear o editar una meta. Los porcentajes van como número normal (10 = 10 %). */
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

/** Porcentaje a puntos base: 10 → 1000. Así no se guardan decimales. */
const toBp = (pct: number) => Math.round(pct * 100);

/** Revisa los datos antes de guardar; lanza un error con un mensaje para la persona. */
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

/** Crea una meta y devuelve su id. Los porcentajes se guardan en puntos base (10 % = 1000). */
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

/** Cambia los datos de una meta. Lo ya apartado no se toca. */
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

/** Oculta la meta (por ejemplo, al lograrla) sin borrar lo apartado. */
export async function archiveGoal(db: Db, id: string): Promise<void> {
  await db.run('UPDATE goals SET archived = 1 WHERE id = ?', [id]);
}

/** Deshace `archiveGoal`. */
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

/** Deshace un "apartar" o "sacar". */
export async function undoContribution(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM goal_contributions WHERE id = ?', [id]);
}

/** Una inversión ligada a una meta, con lo que vale hoy. `locked` = no se puede sacar sin castigo (PPR). */
export interface GoalInvestment {
  accountId: string;
  name: string;
  kind: InvestmentKind;
  value: Cents;
  locked: boolean;
}

/**
 * Liga una inversión a una meta. Si ya era de otra meta, se pasa a esta (una inversión es para una sola meta).
 * Devuelve la meta de antes, o null, para poder deshacer.
 */
export async function linkInvestment(db: Db, goalId: string, accountId: string, now = new Date()): Promise<string | null> {
  const account = await getAccount(db, accountId);
  if (!account || account.type !== 'investment') throw new Error('Solo se pueden ligar inversiones');
  const [goal] = await db.query<{ id: string }>('SELECT id FROM goals WHERE id = ?', [goalId]);
  if (!goal) throw new Error('No existe la meta');
  const [before] = await db.query<{ goalId: string }>('SELECT goal_id AS goalId FROM goal_investments WHERE account_id = ?', [accountId]);
  await db.run(
    `INSERT INTO goal_investments (account_id, goal_id, created_at) VALUES (?, ?, ?)
     ON CONFLICT(account_id) DO UPDATE SET goal_id = excluded.goal_id`,
    [accountId, goalId, now.toISOString()],
  );
  return before?.goalId ?? null;
}

/** Quita la inversión de su meta (la inversión no se toca). */
export async function unlinkInvestment(db: Db, accountId: string): Promise<void> {
  await db.run('DELETE FROM goal_investments WHERE account_id = ?', [accountId]);
}

/** La meta activa para la que es una inversión, o null. */
export async function goalForInvestment(db: Db, accountId: string): Promise<{ id: string; name: string } | null> {
  const [row] = await db.query<{ id: string; name: string }>(
    `SELECT g.id, g.name FROM goal_investments gi JOIN goals g ON g.id = gi.goal_id
      WHERE gi.account_id = ? AND g.archived = 0`,
    [accountId],
  );
  return row ?? null;
}

/** Una meta con su avance, el plan para llegar y, si es de casa, el desglose. */
export interface GoalOverview {
  id: string;
  name: string;
  kind: GoalKind;
  icon: string | null;
  targetDate: string | null;
  /** Lo apartado en la app. */
  contributed: Cents;
  infonavit: Cents;
  /** Inversiones ligadas a la meta, con lo que valen hoy. */
  investments: GoalInvestment[];
  /** Lo que valen hoy todas sus inversiones; `locked` es la parte que no se puede sacar sin castigo. */
  invested: Cents;
  locked: Cents;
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

/** Fila de la consulta de metas tal como la devuelve SQLite. */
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

/** La fecha de hace 3 meses, para calcular el ritmo de ahorro reciente. */
function threeMonthsBefore(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 4, d!)).toISOString().slice(0, 10);
}

/** Metas activas (o todas con `includeArchived`) con su avance al día `today` ('YYYY-MM-DD'). */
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
  // Inversiones ligadas: lo que valen hoy y lo que se les metió en los últimos 3 meses (cuenta para el ritmo).
  const links = await db.query<{ accountId: string; goalId: string }>('SELECT account_id AS accountId, goal_id AS goalId FROM goal_investments');
  const byAccount = new Map((await listInvestments(db, today)).map((i) => [i.account.id, i]));
  const recentIn = await db.query<{ accountId: string; net: number }>(
    'SELECT account_id AS accountId, SUM(amount) AS net FROM transactions WHERE date > ? GROUP BY account_id',
    [threeMonthsBefore(today)],
  );
  const recentBy = new Map(recentIn.map((r) => [r.accountId, r.net]));
  const investmentsOf = (goalId: string): GoalInvestment[] =>
    links
      .filter((l) => l.goalId === goalId && byAccount.has(l.accountId))
      .map((l) => {
        const i = byAccount.get(l.accountId)!;
        return { accountId: i.account.id, name: i.account.name, kind: i.kind, value: i.value, locked: isLocked(i.kind) };
      });

  return rows.map((r) => {
    const investments = investmentsOf(r.id);
    const invested = investments.reduce((s, i) => s + i.value, 0);
    const locked = investments.filter((i) => i.locked).reduce((s, i) => s + i.value, 0);
    const recentInvested = investments.reduce((s, i) => s + (recentBy.get(i.accountId) ?? 0), 0);
    const home =
      r.kind === 'home' && r.home_price
        ? (() => {
            const pcts = { downPaymentPct: (r.down_payment_bp ?? 0) / 100, closingCostsPct: (r.closing_costs_bp ?? 0) / 100 };
            return { price: r.home_price, ...pcts, ...homeTarget({ price: r.home_price, ...pcts }) };
          })()
        : null;
    const target = home ? home.downPayment + home.closingCosts : r.target_amount;
    const infonavit = r.kind === 'home' ? r.infonavit_balance : 0;
    const saved = r.contributed + infonavit + invested;
    const plan = planGoal(saved, target, today, r.target_date);
    const pacePerMonth = Math.max(0, Math.round((r.recent + recentInvested) / 3));
    return {
      id: r.id,
      name: r.name,
      kind: r.kind,
      icon: r.icon,
      targetDate: r.target_date,
      contributed: r.contributed,
      infonavit,
      investments,
      invested,
      locked,
      plan,
      pacePerMonth,
      estimated: estimatedDate(today, plan.remaining, pacePerMonth),
      home: home && { price: home.price, downPaymentPct: home.downPaymentPct, closingCostsPct: home.closingCostsPct, downPayment: home.downPayment, closingCosts: home.closingCosts, loan: home.loan },
    };
  });
}

/** Una meta por id, aunque esté archivada. */
export async function getGoal(db: Db, id: string, today: string): Promise<GoalOverview | undefined> {
  return (await listGoals(db, today, { includeArchived: true })).find((g) => g.id === id);
}

/** Un movimiento de la meta: positivo si se apartó, negativo si se sacó. */
export interface Contribution {
  id: string;
  date: string;
  amount: Cents;
}

/** Movimientos de una meta, del más reciente al más viejo. */
export function listContributions(db: Db, goalId: string): Promise<Contribution[]> {
  return db.query<Contribution>(
    'SELECT id, date, amount FROM goal_contributions WHERE goal_id = ? ORDER BY date DESC, created_at DESC',
    [goalId],
  );
}
