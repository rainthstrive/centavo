import { addMonths } from '../bills/dates';
/**
 * Fechas y montos de una tarjeta de crédito. Funciones puras con fechas 'YYYY-MM-DD'.
 * - Fecha de corte: el día del mes en que el banco cierra el periodo (si el mes es corto, el último día).
 * - Fecha límite de pago: el primer día de pago que cae después del corte.
 */
/** Último corte que ya ocurrió (hoy cuenta si hoy es día de corte). */
export function lastCutDate(today, statementDay) {
    const thisMonth = addMonths(today, 0, statementDay);
    return thisMonth <= today ? thisMonth : addMonths(today, -1, statementDay);
}
export function nextCutDate(today, statementDay) {
    const thisMonth = addMonths(today, 0, statementDay);
    return thisMonth > today ? thisMonth : addMonths(today, 1, statementDay);
}
/** Fecha límite para pagar lo del corte `cut`. */
export function dueDateFor(cut, paymentDay) {
    const sameMonth = addMonths(cut, 0, paymentDay);
    return sameMonth > cut ? sameMonth : addMonths(cut, 1, paymentDay);
}
/** Cuántos cortes hay después de `from` y hasta `to` (incluido). */
export function cutsBetween(from, to, statementDay) {
    let n = 0;
    let cut = nextCutDate(from, statementDay);
    while (cut <= to) {
        n++;
        cut = addMonths(cut, 1, statementDay);
    }
    return n;
}
/** Mensualidad de una compra a meses: la última absorbe el redondeo para que la suma dé exacto. */
export function installment(amount, months, index) {
    const base = Math.floor(amount / months);
    return index === months ? amount - base * (months - 1) : base;
}
/** Cuánto de la compra ya se cobró en los cortes hasta `cut`, y cuántas mensualidades van. */
export function msiBilled(p, cut, statementDay) {
    const k = Math.min(p.months, cutsBetween(p.date, cut, statementDay));
    let billed = 0;
    for (let i = 1; i <= k; i++)
        billed += installment(p.amount, p.months, i);
    return { paidInstallments: k, billed };
}
export function cardStatement(today, c) {
    const cut = lastCutDate(today, c.statementDay);
    const msiPending = c.msi
        .filter((p) => p.date <= cut)
        .reduce((sum, p) => sum + (p.amount - msiBilled(p, cut, c.statementDay).billed), 0);
    const noInterest = Math.max(0, c.debtAtCut - msiPending);
    return {
        cut,
        dueDate: dueDateFor(cut, c.paymentDay),
        noInterest,
        remaining: Math.max(0, noInterest - c.paidSinceCut),
        msiPending,
    };
}
