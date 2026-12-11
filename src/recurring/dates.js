import { addMonths } from '../bills/dates';
/** Primera fecha que toca en `from` o después. */
export function nextOccurrence(from, frequency, day) {
    if (frequency === 'monthly') {
        const thisMonth = addMonths(from, 0, day);
        return thisMonth >= from ? thisMonth : addMonths(from, 1, day);
    }
    const fifteenth = addMonths(from, 0, 15);
    if (fifteenth >= from)
        return fifteenth;
    return addMonths(from, 0, 31); // último día del mes
}
/** La que sigue después de `date` (una ya registrada). */
export function followingOccurrence(date, frequency, day) {
    const [y, m, d] = date.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    return nextOccurrence(next, frequency, day);
}
/** Todas las fechas desde `start` hasta `today` (incluidas). Máximo 60 para no inventar años de movimientos. */
export function dueDates(start, today, frequency, day) {
    const out = [];
    let d = start;
    while (d <= today && out.length < 60) {
        out.push(d);
        d = followingOccurrence(d, frequency, day);
    }
    return out;
}
