/**
 * Cálculo de vencimientos de recibos. Funciones puras con fechas 'YYYY-MM-DD',
 * sin zonas horarias: un recibo vence un día del calendario, no a una hora.
 */

/** '2026-12-11' → [2026, 12, 11]. */
function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number);
  return [y!, m!, d!];
}

/** [2026, 12, 1] → '2026-12-01'. */
function fmt(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Días del mes `m` (1 a 12) del año `y`; toma en cuenta años bisiestos. */
function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Fecha con el día `day` en el mes que resulta de sumar `months`; si el mes es corto, el último día. */
export function addMonths(iso: string, months: number, day: number): string {
  const [y, m] = parts(iso);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return fmt(ny, nm, Math.min(day, daysInMonth(ny, nm)));
}

/** Primer vencimiento a partir de hoy: este mes si aún no pasa el día, si no el siguiente. */
export function firstDueDate(today: string, dueDay: number): string {
  const thisMonth = addMonths(today, 0, dueDay);
  return thisMonth >= today ? thisMonth : addMonths(today, 1, dueDay);
}

/** Días de `from` a `to` (negativo si `to` ya pasó). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Cuándo vence un recibo: el primer vencimiento y cada cuántos meses se repite. */
export interface BillSchedule {
  firstDueDate: string;
  frequencyMonths: number;
  dueDay: number;
}

/** Siguiente vencimiento por pagar: el primero si nunca se ha pagado, o el que sigue al último pagado. */
export function nextDueDate(bill: BillSchedule, lastPaidDueDate: string | null): string {
  if (!lastPaidDueDate) return bill.firstDueDate;
  return addMonths(lastPaidDueDate, bill.frequencyMonths, bill.dueDay);
}

/** Qué tan urgente es un vencimiento: vencido, hoy, pronto (dentro de los días de aviso) o después. */
export type DueStatus = 'overdue' | 'today' | 'soon' | 'later';

/** Estado de un vencimiento y cuántos días faltan (negativo si ya pasó). */
export function dueStatus(dueDate: string, today: string, reminderDays: number): { status: DueStatus; days: number } {
  const days = daysBetween(today, dueDate);
  if (days < 0) return { status: 'overdue', days };
  if (days === 0) return { status: 'today', days };
  if (days <= reminderDays) return { status: 'soon', days };
  return { status: 'later', days };
}
