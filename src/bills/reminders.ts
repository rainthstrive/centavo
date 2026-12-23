import { daysBetween } from './dates';

/**
 * Avisos del teléfono para recibos, y utilidades que comparten todos los avisos (fechas en palabras e ids).
 */

/** Lo mínimo de un recibo para armar sus avisos. */
export interface ReminderBill {
  id: string;
  name: string;
  nextDue: string;
  reminderDays: number;
}

/** Un aviso por programar en el teléfono. */
export interface Reminder {
  /** Id numérico estable (las notificaciones locales necesitan un entero de 32 bits). */
  id: number;
  /** Día en que se muestra el aviso, hora local. */
  date: string;
  /** Hora del aviso, 'HH:MM'. Si no viene, a las 10 de la mañana. */
  time?: string;
  /** Pantalla que se abre al tocarlo (sin `#/`), de las permitidas en `src/device/open.ts`. */
  open?: string;
  title: string;
  body: string;
}

/** Nombres de los meses para escribir fechas como se dicen. */
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** '2026-12-20' → '20 de diciembre'. */
export function longDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} de ${months.at(m! - 1)}`;
}

/**
 * Convierte un texto en un número fijo. El teléfono identifica cada aviso con un número; así el mismo
 * aviso siempre tiene el mismo id y reprogramar no lo duplica.
 */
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

/** Suma (o resta) días a una fecha 'YYYY-MM-DD'. */
function shiftDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! + days));
  return t.toISOString().slice(0, 10);
}
