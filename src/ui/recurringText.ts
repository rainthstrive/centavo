import type { Schedule } from '../recurring/dates';

/**
 * Frases sobre pagos e ingresos fijos.
 */

const weekdays = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Día de la semana de una fecha 'YYYY-MM-DD': "viernes". */
export function weekdayName(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return weekdays[new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()]!;
}

/** Cada cuánto se repite, como lo diría una persona: "Cada mes, el día 1". */
export function frequencyText(s: Schedule): string {
  const first = s.dates?.[0];
  switch (s.frequency) {
    case 'monthly':
      return `Cada mes, el día ${s.day}`;
    case 'biweekly':
      return 'Cada quincena (el 15 y el último día del mes)';
    case 'weekly':
      return first ? `Cada semana, en ${weekdayName(first)}` : 'Cada semana';
    case 'fortnightly':
      return first ? `Cada 14 días, en ${weekdayName(first)}` : 'Cada 14 días';
    case 'calendar':
      return 'En las fechas de tu calendario';
  }
}
