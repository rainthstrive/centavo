import { addMonths } from '../bills/dates';
import type { Cents } from '../money/money';

/**
 * Fechas y montos de una tarjeta de crédito. Funciones puras con fechas 'YYYY-MM-DD'.
 * - Fecha de corte: el día del mes en que el banco cierra el periodo (si el mes es corto, el último día).
 * - Fecha límite de pago: el primer día de pago que cae después del corte.
 */

/** Último corte que ya ocurrió (hoy cuenta si hoy es día de corte). */
export function lastCutDate(today: string, statementDay: number): string {
  const thisMonth = addMonths(today, 0, statementDay);
  return thisMonth <= today ? thisMonth : addMonths(today, -1, statementDay);
}

/** Próximo corte después de hoy (si hoy es día de corte, el del mes siguiente). */
export function nextCutDate(today: string, statementDay: number): string {
  const thisMonth = addMonths(today, 0, statementDay);
  return thisMonth > today ? thisMonth : addMonths(today, 1, statementDay);
}

/** Fecha límite para pagar lo del corte `cut`. */
export function dueDateFor(cut: string, paymentDay: number): string {
  const sameMonth = addMonths(cut, 0, paymentDay);
  return sameMonth > cut ? sameMonth : addMonths(cut, 1, paymentDay);
}

/** Cuántos cortes hay después de `from` y hasta `to` (incluido). */
export function cutsBetween(from: string, to: string, statementDay: number): number {
  let n = 0;
  let cut = nextCutDate(from, statementDay);
  while (cut <= to) {
    n++;
    cut = addMonths(cut, 1, statementDay);
  }
  return n;
}

/** Una compra a meses sin intereses: fecha, total y en cuántos meses se cobra. */
export interface MsiPurchase {
  date: string;
  amount: Cents;
  months: number;
}

/** Mensualidad de una compra a meses: la última absorbe el redondeo para que la suma dé exacto. */
export function installment(amount: Cents, months: number, index: number): Cents {
  const base = Math.floor(amount / months);
  return index === months ? amount - base * (months - 1) : base;
}

/** Cuánto de la compra ya se cobró en los cortes hasta `cut`, y cuántas mensualidades van. */
export function msiBilled(p: MsiPurchase, cut: string, statementDay: number): { paidInstallments: number; billed: Cents } {
  const k = Math.min(p.months, cutsBetween(p.date, cut, statementDay));
  let billed = 0;
  for (let i = 1; i <= k; i++) billed += installment(p.amount, p.months, i);
  return { paidInstallments: k, billed };
}

/** Lo que hace falta para calcular el estado de cuenta. */
export interface CardStatementInput {
  statementDay: number;
  paymentDay: number;
  /** Deuda al corte: lo que se debía en la fecha de corte (positivo). */
  debtAtCut: Cents;
  /** Pagos y abonos después del corte (positivo). */
  paidSinceCut: Cents;
  /** Compras a meses hechas hasta el corte. */
  msi: MsiPurchase[];
}

/** Estado de cuenta del último corte. */
export interface CardStatement {
  cut: string;
  /** El siguiente corte, donde entra lo que se compre desde hoy. */
  nextCut: string;
  dueDate: string;
  /** Lo que hay que pagar para no generar intereses: deuda al corte menos lo que falta de meses sin intereses. */
  noInterest: Cents;
  /** Lo que todavía falta pagar de `noInterest`. */
  remaining: Cents;
  /** Parte de compras a meses que todavía no se cobra. */
  msiPending: Cents;
}

/** Calcula el estado de cuenta del último corte: cuánto pagar para no generar intereses y para cuándo. */
export function cardStatement(today: string, c: CardStatementInput): CardStatement {
  const cut = lastCutDate(today, c.statementDay);
  const msiPending = c.msi
    .filter((p) => p.date <= cut)
    .reduce((sum, p) => sum + (p.amount - msiBilled(p, cut, c.statementDay).billed), 0);
  const noInterest = Math.max(0, c.debtAtCut - msiPending);
  return {
    cut,
    nextCut: nextCutDate(today, c.statementDay),
    dueDate: dueDateFor(cut, c.paymentDay),
    noInterest,
    remaining: Math.max(0, noInterest - c.paidSinceCut),
    msiPending,
  };
}
