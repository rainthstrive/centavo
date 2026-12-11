import type { Db } from '../db/types';
import { listBills } from '../repos/bills';
import { scheduleReminders } from './notifications';
import { buildReminders } from './reminders';
import { taxReminders } from '../tax/reminders';

/** Vuelve a programar todos los avisos: recibos activos y fechas fiscales. Se llama tras cualquier cambio. */
export async function syncBillReminders(db: Db, today: string, askPermission = false) {
  try {
    const bills = await listBills(db, today);
    const filed = await db.query<{ year: number }>('SELECT year FROM tax_years WHERE filed_date IS NOT NULL');
    const reminders = [...buildReminders(bills, today), ...taxReminders(today, new Set(filed.map((r) => r.year)))];
    return await scheduleReminders(reminders, askPermission);
  } catch (err) {
    // Un aviso que no se programa no debe impedir usar la app.
    console.error(err);
    return 'unsupported' as const;
  }
}
