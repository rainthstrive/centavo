import type { Reminder } from '../bills/reminders';

/**
 * Avisos fiscales del año: recordatorio de PPR en diciembre (último mes para deducir lo que aportes)
 * y de la declaración anual en abril, mientras no se haya presentado.
 */
export function taxReminders(today: string, filedYears: Set<number>): Reminder[] {
  const y = Number(today.slice(0, 4));
  const out: Reminder[] = [];
  const add = (id: number, date: string, title: string, body: string) => {
    if (date >= today) out.push({ id, date, title, body });
  };
  // Declaración del año pasado (si aún no pasa abril) y la del año en curso (abril del siguiente).
  for (const exercise of [y - 1, y]) {
    if (filedYears.has(exercise)) continue;
    const next = exercise + 1;
    add(1_000_000 + exercise * 10 + 1, `${next}-04-01`, 'Declaración anual', `Ya puedes presentar tu declaración ${exercise}. Revisa en Centavo si te sale saldo a favor.`);
    add(1_000_000 + exercise * 10 + 2, `${next}-04-23`, 'Declaración anual', `Quedan pocos días: la declaración ${exercise} vence el 30 de abril.`);
  }
  add(1_000_000 + y * 10 + 3, `${y}-12-01`, 'Tu PPR', `Lo que aportes a tu PPR antes del 31 de diciembre se puede deducir en tu declaración ${y}.`);
  return out;
}
