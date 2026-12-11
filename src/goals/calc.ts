/**
 * Cálculos de metas y crédito hipotecario. Funciones puras, en centavos.
 * Son estimaciones para orientar; la app lo dice en pantalla.
 */
import { daysBetween } from '../bills/dates';
import type { Cents } from '../money/money';

/** Meses completos que faltan de `today` a `targetDate` (mínimo 0). */
export function monthsUntil(today: string, targetDate: string): number {
  const [ty, tm, td] = today.split('-').map(Number);
  const [gy, gm, gd] = targetDate.split('-').map(Number);
  let months = (gy! - ty!) * 12 + (gm! - tm!);
  if (gd! < td!) months -= 1;
  return Math.max(0, months);
}

/** Cómo va una meta y cuánto apartar para llegar a tiempo. */
export interface GoalPlan {
  saved: Cents;
  target: Cents;
  remaining: Cents;
  ratio: number;
  reached: boolean;
  monthsLeft: number | null;
  /** Lo que hay que apartar al mes para llegar a tiempo (null sin fecha o si ya se llegó). */
  perMonth: Cents | null;
  /** Lo mismo por quincena (la mitad, redondeada hacia arriba). */
  perFortnight: Cents | null;
  /** True si la fecha objetivo ya pasó y no se llegó. */
  late: boolean;
}

/** Plan de una meta: lo apartado contra lo que se necesita y, si tiene fecha, cuánto apartar por mes y quincena. */
export function planGoal(saved: Cents, target: Cents, today: string, targetDate: string | null): GoalPlan {
  const remaining = Math.max(0, target - saved);
  const reached = target > 0 && saved >= target;
  const ratio = target > 0 ? Math.min(1, saved / target) : 0;
  if (!targetDate || reached) {
    return { saved, target, remaining, ratio, reached, monthsLeft: null, perMonth: null, perFortnight: null, late: false };
  }
  const late = daysBetween(today, targetDate) < 0;
  const monthsLeft = monthsUntil(today, targetDate);
  const perMonth = late ? null : Math.ceil(remaining / Math.max(1, monthsLeft));
  return {
    saved,
    target,
    remaining,
    ratio,
    reached,
    monthsLeft,
    perMonth,
    perFortnight: perMonth === null ? null : Math.ceil(perMonth / 2),
    late,
  };
}

/** Fecha estimada para llegar al ritmo dado (centavos por mes), o null si el ritmo es 0. */
export function estimatedDate(today: string, remaining: Cents, perMonth: Cents): string | null {
  if (remaining <= 0) return today;
  if (perMonth <= 0) return null;
  const months = Math.ceil(remaining / perMonth);
  const [y, m] = today.split('-').map(Number);
  const total = y! * 12 + (m! - 1) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`;
}

/**
 * Pago mensual de un crédito a tasa fija (amortización francesa).
 * `annualRatePct` en porcentaje (10.5 = 10.5 %), `years` en años.
 */
export function mortgagePayment(principal: Cents, annualRatePct: number, years: number): Cents {
  const n = Math.round(years * 12);
  if (principal <= 0 || n <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return Math.ceil(principal / n);
  return Math.ceil((principal * r) / (1 - (1 + r) ** -n));
}

/** Desglose de la meta de casa: enganche, gastos de escrituración y lo que se pediría de crédito. */
export interface HomeGoalNumbers {
  /** Precio de la casa. */
  price: Cents;
  /** Porcentaje de enganche (10 = 10 %). */
  downPaymentPct: number;
  /** Porcentaje de gastos de escrituración y avalúo (6 = 6 %). */
  closingCostsPct: number;
}

/** Cuánto hay que juntar para una casa: enganche más gastos, y cuánto se pediría prestado. */
export function homeTarget(h: HomeGoalNumbers): { downPayment: Cents; closingCosts: Cents; target: Cents; loan: Cents } {
  const downPayment = Math.round((h.price * h.downPaymentPct) / 100);
  const closingCosts = Math.round((h.price * h.closingCostsPct) / 100);
  return { downPayment, closingCosts, target: downPayment + closingCosts, loan: Math.max(0, h.price - downPayment) };
}
