import { daysBetween } from '../bills/dates';
import type { Cents } from '../money/money';

/**
 * Cálculos puros de rendimiento: reciben fechas y montos, no tocan la base.
 */

/** Dinero que entró a la inversión (positivo) o salió de ella (negativo) en una fecha. */
export interface Flow {
  date: string;
  amount: Cents;
}

/** Con menos días que estos, un rendimiento "al año" exagera: dos semanas buenas no son un año bueno. */
export const MIN_DAYS_FOR_ANNUAL = 90;

/**
 * Rendimiento al año en puntos base (1000 = 10 %), tomando en cuenta cuándo metiste y sacaste dinero
 * (lo que en finanzas se llama TIR o XIRR).
 *
 * Busca la tasa `r` con la que lo que metiste, creciendo a esa tasa hasta hoy, da lo que vale hoy:
 * Σ aporte × (1 + r)^(años desde el aporte) = valor de hoy. Se resuelve por bisección (sin librerías).
 *
 * Devuelve null si no hay suficientes días, si no hay aportes o si no hay una tasa razonable que cuadre.
 */
export function annualReturn(flows: Flow[], value: Cents, today: string): number | null {
  const used = flows.filter((f) => f.amount !== 0 && f.date <= today);
  if (used.length === 0 || !used.some((f) => f.amount > 0)) return null;
  const first = used.reduce((min, f) => (f.date < min ? f.date : min), used[0]!.date);
  if (daysBetween(first, today) < MIN_DAYS_FOR_ANNUAL) return null;

  const years = used.map((f) => ({ amount: f.amount, years: daysBetween(f.date, today) / 365 }));
  /** Cuánto valdría hoy lo que metiste si hubiera crecido a la tasa `r`, menos lo que vale de verdad. */
  const gap = (r: number) => years.reduce((s, f) => s + f.amount * Math.pow(1 + r, f.years), 0) - value;

  let lo = -0.99;
  let hi = 10;
  let gLo = gap(lo);
  const gHi = gap(hi);
  if (gLo === 0) return Math.round(lo * 10_000);
  if (Math.sign(gLo) === Math.sign(gHi)) return null;
  for (let i = 0; i < 200 && hi - lo > 1e-7; i++) {
    const mid = (lo + hi) / 2;
    const g = gap(mid);
    if (Math.sign(g) === Math.sign(gLo)) {
      lo = mid;
      gLo = g;
    } else {
      hi = mid;
    }
  }
  return Math.round(((lo + hi) / 2) * 10_000);
}
