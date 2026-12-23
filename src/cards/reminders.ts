import { daysBetween } from '../bills/dates';
import { longDate, stableId, type Reminder } from '../bills/reminders';
import { formatMoney, type Cents } from '../money/money';

/**
 * Avisos del teléfono para pagar la tarjeta antes de la fecha límite.
 */

/** Lo mínimo de una tarjeta para armar sus avisos. */
export interface CardReminderInput {
  id: string;
  name: string;
  dueDate: string;
  remaining: Cents;
}

/**
 * Aviso 3 días antes y el día de la fecha límite, solo si falta pagar algo para no generar intereses.
 * Con `hideAmounts` el aviso no dice cuánto, porque se lee con el teléfono bloqueado.
 */
export function cardReminders(cards: CardReminderInput[], today: string, hideAmounts = false): Reminder[] {
  const out: Reminder[] = [];
  for (const c of cards) {
    if (c.remaining <= 0) continue;
    const early = shift(c.dueDate, -3);
    if (daysBetween(today, early) >= 0) {
      out.push({
        id: stableId(`card:${c.id}:${c.dueDate}:early`),
        date: early,
        title: `Paga tu tarjeta ${c.name}`,
        body: hideAmounts
          ? `Para no pagar intereses, paga antes del ${longDate(c.dueDate)}. Ve cuánto en Centavo.`
          : `Para no pagar intereses, paga ${formatMoney(c.remaining)} antes del ${longDate(c.dueDate)}.`,
      });
    }
    if (daysBetween(today, c.dueDate) >= 0) {
      out.push({
        id: stableId(`card:${c.id}:${c.dueDate}:due`),
        date: c.dueDate,
        title: `Hoy es la fecha límite de tu tarjeta ${c.name}`,
        body: hideAmounts
          ? 'Paga hoy para no pagar intereses. Ve cuánto en Centavo.'
          : `Paga ${formatMoney(c.remaining)} hoy para no pagar intereses.`,
      });
    }
  }
  return out;
}

/** Suma (o resta) días a una fecha 'YYYY-MM-DD'. */
function shift(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}
