import type { Cents } from '../money/money';

/**
 * Saldo día por día de efectivo y bancos hasta fin de mes. Función pura.
 * El gasto de todos los días se reparte igual entre los días que faltan (hoy incluido).
 * Dentro de un día, primero entra el dinero y luego sale, como suele pasar con la nómina.
 */

/** Algo que entra o sale un día concreto. */
export interface DayItem {
  date: string;
  name: string;
  /** Positivo si entra, negativo si sale. */
  amount: Cents;
}

/** Cómo queda el efectivo y bancos al final de un día. */
export interface DayBalance {
  date: string;
  /** Saldo al terminar el día. */
  balance: Cents;
  items: DayItem[];
}

/** El primer pago que ya no alcanzaría. */
export interface Shortfall {
  date: string;
  /** Lo que sale ese día y ya no alcanza. */
  names: string[];
  /** Cuánto faltaría (positivo). */
  missing: Cents;
}

/** Resultado de `dailyPlan`. */
export interface DailyPlan {
  days: DayBalance[];
  lowest: { date: string; balance: Cents };
  /** El primer día en que un pago te dejaría en negativo, si pasa. */
  shortfall: Shortfall | null;
}

/** Suma días a una fecha 'YYYY-MM-DD'. */
function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + n)).toISOString().slice(0, 10);
}

/**
 * Recorre los días de `today` a `endDate` partiendo de `start` (centavos), aplicando `items` en su fecha
 * y repartiendo `dailyOut` (gasto de todos los días) en partes iguales.
 */
export function dailyPlan(start: Cents, today: string, endDate: string, items: DayItem[], dailyOut: Cents): DailyPlan {
  const dates: string[] = [];
  for (let d = today; d <= endDate; d = addDays(d, 1)) dates.push(d);
  // Reparto en centavos enteros: los primeros días absorben el sobrante para que la suma dé exacto.
  const base = Math.floor(dailyOut / dates.length);
  let extra = dailyOut - base * dates.length;

  let balance = start;
  let lowest = { date: today, balance: start };
  let shortfall: Shortfall | null = null;
  const days: DayBalance[] = [];
  for (const date of dates) {
    const todays = items.filter((i) => i.date === date);
    const spend = base + (extra > 0 ? 1 : 0);
    if (extra > 0) extra--;
    balance -= spend;
    for (const i of todays.filter((x) => x.amount > 0)) balance += i.amount;
    const outs = todays.filter((x) => x.amount < 0);
    for (const i of outs) balance += i.amount;
    if (!shortfall && outs.length && balance < 0) {
      shortfall = { date, names: outs.map((o) => o.name), missing: -balance };
    }
    if (balance < lowest.balance) lowest = { date, balance };
    days.push({ date, balance, items: todays });
  }
  return { days, lowest, shortfall };
}
