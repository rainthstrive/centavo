import type { Db } from '../db/types';
import { listBills } from '../repos/bills';
import { scheduleReminders } from './notifications';
import { buildReminders } from './reminders';

/** Vuelve a programar los avisos de todos los recibos activos. Se llama tras cualquier cambio. */
export async function syncBillReminders(db: Db, today: string, askPermission = false) {
  try {
    const bills = await listBills(db, today);
    return await scheduleReminders(buildReminders(bills, today), askPermission);
  } catch (err) {
    // Un aviso que no se programa no debe impedir usar la app.
    console.error(err);
    return 'unsupported' as const;
  }
}
