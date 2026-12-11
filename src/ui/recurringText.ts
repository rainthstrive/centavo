import type { Frequency } from '../recurring/dates';

/**
 * Frases sobre pagos e ingresos fijos.
 */

/** Cada cuánto se repite, como lo diría una persona: "Cada mes, el día 1". */
export function frequencyText(frequency: Frequency, day: number): string {
  return frequency === 'biweekly' ? 'Cada quincena (el 15 y el último día del mes)' : `Cada mes, el día ${day}`;
}
