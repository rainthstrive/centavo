/**
 * Cálculos de metas y crédito hipotecario. Funciones puras, en centavos.
 * Son estimaciones para orientar; la app lo dice en pantalla.
 */
import { daysBetween } from '../bills/dates';
/** Meses completos que faltan de `today` a `targetDate` (mínimo 0). */
export function monthsUntil(today, targetDate) {
    const [ty, tm, td] = today.split('-').map(Number);
    const [gy, gm, gd] = targetDate.split('-').map(Number);
    let months = (gy - ty) * 12 + (gm - tm);
    if (gd < td)
        months -= 1;
    return Math.max(0, months);
}
export function planGoal(saved, target, today, targetDate) {
    const remaining = Math.max(0, target - saved);
    const reached = target > 0 && saved >= target;
    const ratio = target > 0 ? Math.min(1, saved / target) : 0;
    if (!targetDate || reached) {
        return { saved, target, remaining, ratio, reached, monthsLeft: null, perMonth: null, perFortnight: null, late: false };
    }
    const late = daysBetween(today, targetDate) < 0;
    const monthsLeft = monthsUntil(today, targetDate);
    const perMonth = late ? null : Math.ceil(remaining / Math.max(1, monthsLeft));
    return {
        saved,
        target,
        remaining,
        ratio,
        reached,
        monthsLeft,
        perMonth,
        perFortnight: perMonth === null ? null : Math.ceil(perMonth / 2),
        late,
    };
}
/** Fecha estimada para llegar al ritmo dado (centavos por mes), o null si el ritmo es 0. */
export function estimatedDate(today, remaining, perMonth) {
    if (remaining <= 0)
        return today;
    if (perMonth <= 0)
        return null;
    const months = Math.ceil(remaining / perMonth);
    const [y, m] = today.split('-').map(Number);
    const total = y * 12 + (m - 1) + months;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`;
}
/**
 * Pago mensual de un crédito a tasa fija (amortización francesa).
 * `annualRatePct` en porcentaje (10.5 = 10.5 %), `years` en años.
 */
export function mortgagePayment(principal, annualRatePct, years) {
    const n = Math.round(years * 12);
    if (principal <= 0 || n <= 0)
        return 0;
    const r = annualRatePct / 100 / 12;
    if (r === 0)
        return Math.ceil(principal / n);
    return Math.ceil((principal * r) / (1 - (1 + r) ** -n));
}
/** Cuánto hay que juntar para una casa: enganche más gastos, y cuánto se pediría prestado. */
export function homeTarget(h) {
    const downPayment = Math.round((h.price * h.downPaymentPct) / 100);
    const closingCosts = Math.round((h.price * h.closingCostsPct) / 100);
    return { downPayment, closingCosts, target: downPayment + closingCosts, loan: Math.max(0, h.price - downPayment) };
}
