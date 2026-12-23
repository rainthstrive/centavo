import { stableId, type Reminder } from '../bills/reminders';
import type { Db } from '../db/types';
import { getSetting, setSetting } from '../repos/settings';

/**
 * Recordatorio diario para anotar lo que gastaste, a la hora que la persona elija. Empieza apagado.
 */

/** Ajuste con la hora ('HH:MM'); vacío o ausente = apagado. */
const KEY = 'daily_reminder';
/** La hora que se propone al encenderlo: en la noche, cuando ya casi no se gasta más. */
export const DEFAULT_DAILY_TIME = '20:00';
/**
 * Cuántos días se dejan programados. Se renuevan cada vez que se abre la app o se anota algo; si nadie la abre en dos
 * semanas, deja de insistir.
 */
export const DAILY_AHEAD = 14;

/** La hora del recordatorio, 'HH:MM', o null si está apagado. */
export async function getDailyTime(db: Db): Promise<string | null> {
  const saved = await getSetting(db, KEY);
  return saved && /^([01]\d|2[0-3]):[0-5]\d$/.test(saved) ? saved : null;
}

/** Guarda la hora ('HH:MM'), o null para apagarlo. Después hay que llamar a `syncBillReminders`. */
export async function setDailyTime(db: Db, time: string | null): Promise<void> {
  await setSetting(db, KEY, time ?? '');
}

/** Fecha local 'YYYY-MM-DD'. */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Si hoy ya se anotó un gasto (aunque sea de otro día): entonces hoy ya no hace falta recordarlo. */
export async function wroteToday(db: Db, now = new Date()): Promise<boolean> {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [row] = await db.query<{ n: number }>(
    'SELECT COUNT(*) AS n FROM transactions WHERE amount < 0 AND transfer_id IS NULL AND created_at >= ?',
    [midnight.toISOString()],
  );
  return (row?.n ?? 0) > 0;
}

/** Un aviso por día a la hora `time`, desde hoy (si no ha pasado la hora y no se ha anotado nada) o desde mañana. */
export function dailyReminders(time: string, now: Date, wrote: boolean): Reminder[] {
  const [hour, minute] = time.split(':').map(Number);
  const passed = now.getHours() * 60 + now.getMinutes() >= hour! * 60 + minute!;
  const first = wrote || passed ? 1 : 0;
  return Array.from({ length: DAILY_AHEAD }, (_, i) => {
    const date = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + first + i));
    return {
      id: stableId(`daily:${date}`),
      date,
      time,
      title: '¿Gastaste algo hoy?',
      body: 'Anótalo antes de que se te olvide. Toma unos segundos.',
      open: 'gasto',
    };
  });
}
