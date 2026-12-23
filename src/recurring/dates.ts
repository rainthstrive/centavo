import { addMonths, daysBetween } from '../bills/dates';

/**
 * Cuándo toca un movimiento fijo:
 * - 'monthly': cada mes el día `day` (en meses cortos, el último día).
 * - 'biweekly': cada quincena, el 15 y el último día del mes (como se paga mucha nómina en México).
 * - 'weekly': cada 7 días, contados desde la fecha de `dates`.
 * - 'fortnightly': catorcenal, cada 14 días contados desde la fecha de `dates`. No es lo mismo que la quincena.
 * - 'calendar': solo en las fechas de `dates`, como un calendario de nómina donde los festivos mueven el pago.
 */
export type Frequency = 'monthly' | 'biweekly' | 'weekly' | 'fortnightly' | 'calendar';

/** Las reglas para saber cuándo toca un fijo. */
export interface Schedule {
  frequency: Frequency;
  /** Día del mes para 'monthly'; se ignora en las demás. */
  day: number;
  /** Fechas 'YYYY-MM-DD': una de referencia en 'weekly' y 'fortnightly', todas en 'calendar'. */
  dates?: string[];
}

/** Suma días a una fecha 'YYYY-MM-DD'. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

/** ¿Es una fecha 'YYYY-MM-DD' que existe? ('2027-02-30' no existe). */
export function isDate(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && addDays(text, 0) === text;
}

/** Fechas en orden y sin repetir. */
export function sortDates(dates: string[]): string[] {
  return [...new Set(dates)].sort();
}

/** Primera fecha que toca en `from` o después, o null si ya no quedan fechas en el calendario. */
export function nextOccurrence(from: string, s: Schedule): string | null {
  if (s.frequency === 'calendar') return sortDates(s.dates ?? []).find((d) => d >= from) ?? null;
  if (s.frequency === 'weekly' || s.frequency === 'fortnightly') {
    const first = s.dates?.[0];
    if (!first) return null;
    if (first >= from) return first;
    const step = s.frequency === 'weekly' ? 7 : 14;
    return addDays(first, Math.ceil(daysBetween(first, from) / step) * step);
  }
  if (s.frequency === 'monthly') {
    const thisMonth = addMonths(from, 0, s.day);
    return thisMonth >= from ? thisMonth : addMonths(from, 1, s.day);
  }
  const fifteenth = addMonths(from, 0, 15);
  if (fifteenth >= from) return fifteenth;
  return addMonths(from, 0, 31); // último día del mes
}

/** La que sigue después de `date` (una ya registrada), o null si era la última del calendario. */
export function followingOccurrence(date: string, s: Schedule): string | null {
  return nextOccurrence(addDays(date, 1), s);
}

/**
 * Todas las fechas desde `start` hasta `today` (incluidas). Máximo 60 para no inventar años de movimientos.
 * `start` en null (un calendario sin fechas pendientes) no da ninguna.
 */
export function dueDates(start: string | null, today: string, s: Schedule): string[] {
  const out: string[] = [];
  let d = start;
  while (d !== null && d <= today && out.length < 60) {
    out.push(d);
    d = followingOccurrence(d, s);
  }
  return out;
}

/**
 * Completa un calendario cada 14 días a partir de su última fecha, hasta el fin de ese año. Si la última ya es la
 * final del año, llena el siguiente. Así solo queda corregir las fechas que la empresa mueve.
 */
export function fillFortnights(dates: string[]): string[] {
  const out = sortDates(dates);
  const last = out.at(-1);
  if (!last) return out;
  let d = addDays(last, 14);
  const year = d.slice(0, 4);
  while (d.slice(0, 4) === year) {
    out.push(d);
    d = addDays(d, 14);
  }
  return out;
}
