import type { Cents } from '../money/money';

/**
 * Cálculos de la predicción de gastos. Funciones puras, sin librerías:
 * sumas, promedios y una mediana. Todo pasa en el teléfono.
 */

/** El valor de en medio al ordenar; con cantidad par, el promedio de los dos de en medio. */
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Lo que "sueles" gastar en un mes, a partir de los meses anteriores (del más viejo al más reciente).
 * - Un mes raro (más del doble de lo normal) cuenta como el doble de lo normal, para que una compra
 *   grande y única no infle la predicción.
 * - Los meses recientes pesan más: el último pesa n, el primero pesa 1.
 */
export function typicalMonth(months: Cents[]): Cents {
  if (months.length === 0) return 0;
  const m = median(months);
  const capped = m > 0 ? months.map((v) => Math.min(v, 2 * m)) : months;
  let sum = 0;
  let weights = 0;
  capped.forEach((v, i) => {
    sum += v * (i + 1);
    weights += i + 1;
  });
  return Math.round(sum / weights);
}

/** Qué tanto varía de un mes a otro (desviación estándar). */
export function spread(months: Cents[]): Cents {
  if (months.length < 2) return 0;
  const avg = months.reduce((a, b) => a + b, 0) / months.length;
  const variance = months.reduce((a, v) => a + (v - avg) ** 2, 0) / (months.length - 1);
  return Math.round(Math.sqrt(variance));
}

/** Suma meses a 'YYYY-MM'. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y! * 12 + (m! - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Meses 'YYYY-MM' anteriores a `month`, del más viejo al más reciente. */
export function previousMonths(month: string, count: number): string[] {
  const out: string[] = [];
  for (let i = count; i >= 1; i--) out.push(shiftMonth(month, -i));
  return out;
}

/**
 * Meses completos de historia que se pueden usar (máximo 6). El mes en que empezaste a anotar
 * cuenta solo si empezaste en los primeros 5 días; si no, quedó a medias y engañaría al promedio.
 */
export function historyMonths(month: string, firstDate: string | null, max = 6): string[] {
  if (!firstDate) return [];
  const firstMonth = firstDate.slice(0, 7);
  const start = Number(firstDate.slice(8, 10)) <= 5 ? firstMonth : shiftMonth(firstMonth, 1);
  return previousMonths(month, max).filter((m) => m >= start && m < month);
}

/**
 * Lo que falta por salir en una categoría este mes:
 * lo seguro que ya está programado, o lo que sueles gastar menos lo que ya llevas, lo que sea mayor.
 */
export function remainingInCategory(typical: Cents, spentSoFar: Cents, known: Cents): Cents {
  return Math.max(known, typical - spentSoFar, 0);
}

/**
 * Temporadas: si el mismo mes del año pasado gastaste bastante más de lo normal en una categoría
 * (diciembre, enero, regreso a clases), se espera lo del año pasado. Solo sube, nunca baja.
 */
export function seasonalTypical(typical: Cents, lastYear: Cents | null): Cents {
  if (lastYear === null) return typical;
  return lastYear > typical * 1.15 && lastYear - typical >= 200_00 ? lastYear : typical;
}

/** Qué tanto acertó: 100 % si gastaste justo lo calculado; baja según la diferencia. */
export function hitRate(predicted: Cents, actual: Cents): number {
  const base = Math.max(predicted, actual);
  if (base <= 0) return 100;
  return Math.max(0, Math.round((1 - Math.abs(actual - predicted) / base) * 100));
}
