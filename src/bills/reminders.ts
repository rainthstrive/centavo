import { daysBetween } from './dates';

export interface ReminderBill {
  id: string;
  name: string;
  nextDue: string;
  reminderDays: number;
}

export interface Reminder {
  /** Id numérico estable (las notificaciones locales necesitan un entero de 32 bits). */
  id: number;
  /** Día en que se muestra el aviso, a las 10 de la mañana hora local. */
  date: string;
  title: string;
  body: string;
}

const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function longDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} de ${months.at(m! - 1)}`;
}

export function stableId(text: string): number {
  let h = 0;
  for (const ch of text) h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0;
  return Math.abs(h) % 2_000_000_000;
}

/** Avisos para el próximo vencimiento de cada recibo: unos días antes y el mismo día. Sin fechas pasadas. */
export function buildReminders(bills: ReminderBill[], today: string): Reminder[] {
  const out: Reminder[] = [];
  for (const b of bills) {
    const earlyDate = shiftDays(b.nextDue, -b.reminderDays);
    if (b.reminderDays > 0 && daysBetween(today, earlyDate) >= 0) {
      out.push({
        id: stableId(`${b.id}:${b.nextDue}:early`),
        date: earlyDate,
        title: `Tu recibo de ${b.name} vence pronto`,
        body: `Vence el ${longDate(b.nextDue)}. Ábrelo en Centavo para marcarlo como pagado.`,
      });
    }
    if (daysBetween(today, b.nextDue) >= 0) {
      out.push({
        id: stableId(`${b.id}:${b.nextDue}:due`),
        date: b.nextDue,
        title: `Hoy vence tu recibo de ${b.name}`,
        body: 'Si ya lo pagaste, márcalo como pagado en Centavo.',
      });
    }
  }
  return out;
}

function shiftDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! + days));
  return t.toISOString().slice(0, 10);
}
