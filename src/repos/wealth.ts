import type { Db } from '../db/types';
import type { Cents } from '../money/money';
import { addMonths } from '../bills/dates';
import { shiftMonth } from '../forecast/calc';
import { isSpendable, listAccounts } from './accounts';
import { isLocked, listValues, valueAsOf, type InvestmentMove } from './investments';

/**
 * Patrimonio neto: todo lo que tienes menos todo lo que debes.
 *
 * Tienes: efectivo y bancos, lo que valen tus inversiones, lo que llevas para el retiro (Afore y PPR) y tu subcuenta de vivienda Infonavit (si la anotaste en
 * la meta de casa). Debes: tarjetas de crédito y préstamos. Lo apartado para metas no se suma aparte porque ese
 * dinero ya está en tus cuentas.
 */

/** Las partes del patrimonio de hoy. `debts` va en positivo: lo que debes. */
export interface NetWorth {
  cash: Cents;
  /** Inversiones que se pueden sacar (CETES, fondos, acciones, otra). */
  investments: Cents;
  /** Para el retiro: Afore y PPR. */
  retirement: Cents;
  infonavit: Cents;
  debts: Cents;
  total: Cents;
}

/** El patrimonio al cierre de un mes (o a hoy, en el mes actual). Sin Infonavit: de él solo se sabe el saldo de hoy. */
export interface NetWorthPoint {
  month: string;
  date: string;
  total: Cents;
}

/** Cuántos meses hacia atrás se muestran como máximo. */
export const HISTORY_MONTHS = 12;

/**
 * Patrimonio de hoy y cómo ha cambiado mes a mes (hasta 12 meses, desde que hay datos).
 * `change` es lo que subió o bajó desde el cierre del mes pasado; null si aún no hay mes pasado.
 */
export async function netWorth(db: Db, today: string): Promise<{ now: NetWorth; history: NetWorthPoint[]; change: Cents | null }> {
  const accounts = await listAccounts(db);
  const moves = await db.query<InvestmentMove & { accountId: string }>(
    'SELECT account_id AS accountId, date, amount, created_at AS createdAt FROM transactions ORDER BY date, created_at',
  );
  const movesBy = new Map<string, InvestmentMove[]>();
  for (const m of moves) {
    const list = movesBy.get(m.accountId) ?? [];
    list.push(m);
    movesBy.set(m.accountId, list);
  }
  const valuesBy = new Map(
    await Promise.all(accounts.filter((a) => a.type === 'investment').map(async (a) => [a.id, await listValues(db, a.id)] as const)),
  );
  const [home] = await db.query<{ infonavit: number | null }>(
    "SELECT SUM(infonavit_balance) AS infonavit FROM goals WHERE kind = 'home' AND archived = 0",
  );
  const infonavit = home?.infonavit ?? 0;

  /**
   * Las partes del patrimonio al cierre de `date` (sin Infonavit). Los saldos iniciales cuentan en todos los meses:
   * son lo que ya tenías (o debías) antes de anotarlo, así agregar una cuenta no parece que subió o bajó tu dinero.
   */
  const at = (date: string) => {
    let cash = 0;
    let investments = 0;
    let retirement = 0;
    let debts = 0;
    for (const a of accounts) {
      const own = movesBy.get(a.id) ?? [];
      if (a.type === 'investment') {
        const v = valueAsOf(a, own, valuesBy.get(a.id) ?? [], date).value;
        if (isLocked(a.investmentKind ?? 'otra')) retirement += v;
        else investments += v;
        continue;
      }
      const balance = a.openingBalance + own.filter((m) => m.date <= date).reduce((s, m) => s + m.amount, 0);
      if (isSpendable(a)) cash += balance;
      else debts -= balance; // tarjetas y préstamos: el saldo negativo es lo que se debe
    }
    return { cash, investments, retirement, debts };
  };

  // Hoy cuenta todo lo registrado, aunque tenga fecha futura, para que cuadre con Mis cuentas.
  const parts = at('9999-12-31');
  const now: NetWorth = { ...parts, infonavit, total: parts.cash + parts.investments + parts.retirement + infonavit - parts.debts };

  // Desde el mes en que empezaste a anotar (primera cuenta o primer movimiento), máximo 12 meses atrás.
  const [created] = await db.query<{ first: string | null }>('SELECT MIN(substr(created_at, 1, 10)) AS first FROM accounts');
  const starts = [created?.first ?? '', moves[0]?.date ?? ''].filter(Boolean).sort();
  const month = today.slice(0, 7);
  const first = starts[0] ? starts[0].slice(0, 7) : month;
  const history: NetWorthPoint[] = [];
  for (let i = HISTORY_MONTHS - 1; i >= 0; i--) {
    const m = shiftMonth(month, -i);
    if (m < first) continue;
    const date = i === 0 ? today : addMonths(`${m}-01`, 0, 31);
    const p = at(i === 0 ? '9999-12-31' : date);
    history.push({ month: m, date, total: p.cash + p.investments + p.retirement - p.debts });
  }
  const prev = history.length >= 2 ? history[history.length - 2]! : null;
  const current = history[history.length - 1];
  return { now, history, change: prev && current ? current.total - prev.total : null };
}
