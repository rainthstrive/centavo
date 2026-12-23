import type { Db } from '../db/types';
import { listBills } from '../repos/bills';
import { scheduleReminders } from './notifications';
import { buildReminders } from './reminders';
import { taxReminders } from '../tax/reminders';
import { cardReminders } from '../cards/reminders';
import { listAccounts } from '../repos/accounts';
import { cardOverview } from '../repos/cards';
import { forecastMonth } from '../repos/forecast';
import { shortfallReminders } from '../forecast/reminders';
import { formatMoney } from '../money/money';
import { roundAbout } from '../ui/forecastText';
import { getHideByDefault } from '../ui/privacy';
import { getTools } from '../repos/tools';
import { dailyReminders, getDailyTime, wroteToday } from '../daily/reminders';

/**
 * Punto único para programar los avisos del teléfono. Android e iOS reemplazan todos los avisos pendientes
 * al programar, así que aquí se juntan los de recibos, tarjetas, impuestos, saldo que no alcanza y el de anotar.
 */

/**
 * Vuelve a programar todos los avisos: recibos, tarjetas, fechas fiscales (si Mis impuestos está encendida) y
 * saldo que no alcanza. Se llama tras cualquier cambio.
 */
export async function syncBillReminders(db: Db, today: string, askPermission = false) {
  try {
    const bills = await listBills(db, today);
    const filed = await db.query<{ year: number }>('SELECT year FROM tax_years WHERE filed_date IS NOT NULL');
    const cards = [];
    for (const a of (await listAccounts(db)).filter((x) => x.type === 'credit')) {
      const o = await cardOverview(db, a.id, today);
      if (o?.statement) cards.push({ id: a.id, name: a.name, dueDate: o.statement.dueDate, remaining: o.statement.remaining });
    }
    // Los avisos de impuestos (declaración en abril, PPR en diciembre) solo si la persona usa esa herramienta.
    const tools = await getTools(db);
    // La notificación se ve con el teléfono bloqueado: con los datos ocultos no lleva cantidades. Depende del ajuste y
    // no del ojo, porque el aviso llega días después, con la app cerrada.
    const hide = await getHideByDefault(db);
    const reminders = [
      ...buildReminders(bills, today),
      ...(tools.taxes ? taxReminders(today, new Set(filed.map((r) => r.year))) : []),
      ...cardReminders(cards, today, hide),
      ...shortfallReminders((await forecastMonth(db, today)).plan.shortfall, today, hide ? null : (c) => formatMoney(roundAbout(c))),
    ];
    const daily = await getDailyTime(db);
    if (daily) reminders.push(...dailyReminders(daily, new Date(), await wroteToday(db)));
    return await scheduleReminders(reminders, askPermission);
  } catch (err) {
    // Un aviso que no se programa no debe impedir usar la app.
    console.error(err);
    return 'unsupported' as const;
  }
}
