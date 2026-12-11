/**
 * Cálculo de vencimientos de recibos. Funciones puras con fechas 'YYYY-MM-DD',
 * sin zonas horarias: un recibo vence un día del calendario, no a una hora.
 */
function parts(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return [y, m, d];
}
function fmt(y, m, d) {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
/** Fecha con el día `day` en el mes que resulta de sumar `months`; si el mes es corto, el último día. */
export function addMonths(iso, months, day) {
    const [y, m] = parts(iso);
    const total = y * 12 + (m - 1) + months;
    const ny = Math.floor(total / 12);
    const nm = (total % 12) + 1;
    return fmt(ny, nm, Math.min(day, daysInMonth(ny, nm)));
}
/** Primer vencimiento a partir de hoy: este mes si aún no pasa el día, si no el siguiente. */
export function firstDueDate(today, dueDay) {
    const thisMonth = addMonths(today, 0, dueDay);
    return thisMonth >= today ? thisMonth : addMonths(today, 1, dueDay);
}
/** Días de `from` a `to` (negativo si `to` ya pasó). */
export function daysBetween(from, to) {
    const [fy, fm, fd] = parts(from);
    const [ty, tm, td] = parts(to);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}
/** Siguiente vencimiento por pagar: el primero si nunca se ha pagado, o el que sigue al último pagado. */
export function nextDueDate(bill, lastPaidDueDate) {
    if (!lastPaidDueDate)
        return bill.firstDueDate;
    return addMonths(lastPaidDueDate, bill.frequencyMonths, bill.dueDay);
}
export function dueStatus(dueDate, today, reminderDays) {
    const days = daysBetween(today, dueDate);
    if (days < 0)
        return { status: 'overdue', days };
    if (days === 0)
        return { status: 'today', days };
    if (days <= reminderDays)
        return { status: 'soon', days };
    return { status: 'later', days };
}
