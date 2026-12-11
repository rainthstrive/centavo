import { daysBetween } from '../bills/dates';
import { longDate, stableId } from '../bills/reminders';
import { formatMoney } from '../money/money';
/** Aviso 3 días antes y el día de la fecha límite, solo si falta pagar algo para no generar intereses. */
export function cardReminders(cards, today) {
    const out = [];
    for (const c of cards) {
        if (c.remaining <= 0)
            continue;
        const early = shift(c.dueDate, -3);
        if (daysBetween(today, early) >= 0) {
            out.push({
                id: stableId(`card:${c.id}:${c.dueDate}:early`),
                date: early,
                title: `Paga tu tarjeta ${c.name}`,
                body: `Para no pagar intereses, paga ${formatMoney(c.remaining)} antes del ${longDate(c.dueDate)}.`,
            });
        }
        if (daysBetween(today, c.dueDate) >= 0) {
            out.push({
                id: stableId(`card:${c.id}:${c.dueDate}:due`),
                date: c.dueDate,
                title: `Hoy es la fecha límite de tu tarjeta ${c.name}`,
                body: `Paga ${formatMoney(c.remaining)} hoy para no pagar intereses.`,
            });
        }
    }
    return out;
}
function shift(iso, days) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
