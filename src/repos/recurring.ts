import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';
import { addDays, dueDates, followingOccurrence, isDate, nextOccurrence, sortDates, type Schedule } from '../recurring/dates';
import { addExpense, addIncome } from './transactions';

/**
 * Pagos e ingresos fijos: nómina, renta, suscripciones.
 * Cada regla guarda la siguiente fecha que toca (`next_date`). Al abrir Inicio, `runDueRecurring` crea los
 * movimientos de todas las fechas que ya pasaron y avanza la fecha, así se anotan solos. En un calendario de fechas,
 * `next_date` queda en null cuando ya pasó la última, y «Para hoy» pide las que siguen.
 */

/** Lo que la persona escribe al crear o editar un fijo. `amount` siempre positivo; `kind` dice si entra o sale. */
export interface RecurringInput extends Schedule {
  kind: 'expense' | 'income';
  name: string;
  amount: Cents;
  accountId: string;
  categoryId: string;
}

/** Un fijo guardado, con la siguiente fecha y los nombres de su cuenta y categoría. */
export interface Recurring extends RecurringInput {
  id: string;
  dates: string[];
  /** Siguiente fecha que toca, o null si su calendario ya no tiene más. */
  nextDate: string | null;
  active: boolean;
  icon: string | null;
  categoryName: string;
  accountName: string;
}

/** Revisa los datos antes de guardar; lanza un error con un mensaje para la persona. */
function check(r: RecurringInput) {
  if (!r.name.trim()) throw new Error('Ponle un nombre');
  if (!Number.isSafeInteger(r.amount) || r.amount <= 0) throw new Error('El importe debe ser mayor a cero');
  if (r.frequency === 'monthly' && (!Number.isInteger(r.day) || r.day < 1 || r.day > 31)) throw new Error('Día inválido');
  const dated = r.frequency === 'weekly' || r.frequency === 'fortnightly' || r.frequency === 'calendar';
  if (dated && (!r.dates?.length || !r.dates.every(isDate))) throw new Error('Escribe una fecha válida');
}

/** Deja solo lo que usa cada forma de repetirse, para no guardar un día o unas fechas que ya no aplican. */
function cleanSchedule({ frequency, day, dates = [] }: Schedule): Required<Schedule> {
  if (frequency === 'monthly') return { frequency, day, dates: [] };
  if (frequency === 'calendar') return { frequency, day: 0, dates: sortDates(dates) };
  return { frequency, day: 0, dates: frequency === 'biweekly' ? [] : dates.slice(0, 1) };
}

/** Da de alta un movimiento fijo. La primera vez toca en `from` o después (por omisión, hoy). */
export async function addRecurring(db: Db, r: RecurringInput, from: string, now = new Date()): Promise<string> {
  check(r);
  const id = newId();
  const s = cleanSchedule(r);
  await db.run(
    `INSERT INTO recurring (id, kind, name, amount, account_id, category_id, frequency, day, dates, next_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, r.kind, r.name.trim(), r.amount, r.accountId, r.categoryId, s.frequency, s.day, s.dates.join(','), nextOccurrence(from, s), now.toISOString()],
  );
  return id;
}

/**
 * Cambia un fijo. La siguiente fecha se recalcula desde hoy; lo ya anotado no se toca. Si el de hoy ya se anotó,
 * se recalcula desde mañana, para no anotarlo otra vez al corregir algo el mismo día de pago.
 */
export async function updateRecurring(db: Db, id: string, r: RecurringInput, today: string): Promise<void> {
  check(r);
  const s = cleanSchedule(r);
  const old = await getRecurring(db, id);
  const doneToday = !!old && old.nextDate !== today && nextOccurrence(today, old) === today;
  const from = doneToday ? addDays(today, 1) : today;
  await db.run(
    `UPDATE recurring SET kind = ?, name = ?, amount = ?, account_id = ?, category_id = ?, frequency = ?, day = ?, dates = ?, next_date = ?
      WHERE id = ?`,
    [r.kind, r.name.trim(), r.amount, r.accountId, r.categoryId, s.frequency, s.day, s.dates.join(','), nextOccurrence(from, s), id],
  );
}

/** Pausar deja de registrarlo; al reanudar, sigue desde hoy (no registra lo que pasó en la pausa). */
export async function setRecurringActive(db: Db, id: string, active: boolean, today: string): Promise<void> {
  const r = await getRecurring(db, id);
  if (!r) return;
  // Si la siguiente es futura (o ya no hay) se queda igual: lo de hoy, si tocaba, ya está anotado.
  const next = r.nextDate !== null && r.nextDate <= today ? nextOccurrence(today, r) : r.nextDate;
  await db.run('UPDATE recurring SET active = ?, next_date = ? WHERE id = ?', [active ? 1 : 0, next, id]);
}

/** Borra la regla; los movimientos que ya creó se quedan. */
export async function deleteRecurring(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM recurring WHERE id = ?', [id]);
}

/** Todos los fijos: activos primero, luego ingresos antes que gastos, por fecha. */
export async function listRecurring(db: Db): Promise<Recurring[]> {
  const rows = await db.query<Omit<Recurring, 'active' | 'dates'> & { active: number; dates: string }>(
    `SELECT r.id, r.kind, r.name, r.amount, r.account_id AS accountId, r.category_id AS categoryId, r.frequency, r.day, r.dates,
            r.next_date AS nextDate, r.active, c.icon, c.name AS categoryName, a.name AS accountName
       FROM recurring r
       JOIN categories c ON c.id = r.category_id
       JOIN accounts a ON a.id = r.account_id
      ORDER BY r.active DESC, r.kind DESC, r.next_date`,
  );
  return rows.map((r) => ({ ...r, active: Boolean(r.active), dates: r.dates ? r.dates.split(',') : [] }));
}

/** Un fijo por id. */
export async function getRecurring(db: Db, id: string): Promise<Recurring | undefined> {
  return (await listRecurring(db)).find((r) => r.id === id);
}

/** Un movimiento que se anotó solo; Inicio lo muestra con opción de deshacer. */
export interface AutoRun {
  recurringId: string;
  transactionId: string;
  name: string;
  kind: 'expense' | 'income';
  amount: Cents;
  date: string;
}

/**
 * Registra todo lo que ya tocó hasta hoy (por ejemplo, si no abriste la app en una semana)
 * y avanza `next_date`. Devuelve lo registrado para avisarlo en Inicio con opción de deshacer.
 */
export async function runDueRecurring(db: Db, today: string, now = new Date()): Promise<AutoRun[]> {
  const due = (await listRecurring(db)).filter((r) => r.active && r.nextDate !== null && r.nextDate <= today);
  const out: AutoRun[] = [];
  for (const r of due) {
    await db.transaction(async () => {
      let last = today;
      for (const date of dueDates(r.nextDate, today, r)) {
        const movement = { accountId: r.accountId, categoryId: r.categoryId, amount: r.amount, date, note: r.name };
        const txId = r.kind === 'expense' ? await addExpense(db, movement, now) : await addIncome(db, movement, now);
        await db.run('UPDATE transactions SET payee = ? WHERE id = ?', [r.name, txId]);
        out.push({ recurringId: r.id, transactionId: txId, name: r.name, kind: r.kind, amount: r.amount, date });
        last = date;
      }
      await db.run('UPDATE recurring SET next_date = ? WHERE id = ?', [followingOccurrence(last, r), r.id]);
    });
  }
  return out;
}
