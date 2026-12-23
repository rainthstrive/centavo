import { longDate, stableId, type Reminder } from '../bills/reminders';
import { daysBetween } from '../bills/dates';
import type { Shortfall } from './daily';

/**
 * Aviso del teléfono cuando la predicción ve que un pago no va a alcanzar.
 */

/** Con cuántos días de anticipación se avisa. */
const AHEAD = 2;

/**
 * Un aviso 2 días antes del primer pago que no alcanzaría (o hoy, si es antes). `about` escribe la cantidad que
 * faltaría; con null el aviso no la dice, porque se lee con el teléfono bloqueado.
 */
export function shortfallReminders(s: Shortfall | null, today: string, about: ((c: number) => string) | null): Reminder[] {
  if (!s || daysBetween(today, s.date) < 0) return [];
  const [y, m, d] = s.date.split('-').map(Number);
  const early = new Date(Date.UTC(y!, m! - 1, d! - AHEAD)).toISOString().slice(0, 10);
  return [
    {
      id: stableId(`forecast:${s.date}`),
      date: early < today ? today : early,
      title: `Ojo: tu dinero no alcanza para el ${longDate(s.date)}`,
      body: `Cuando salga ${s.names.join(' y ')} ${about ? `te faltarían unos ${about(s.missing)}` : 'te faltaría dinero'} en efectivo y bancos. Revísalo en Centavo.`,
    },
  ];
}
