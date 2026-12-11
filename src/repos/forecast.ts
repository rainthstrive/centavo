import type { Db } from '../db/types';
import type { Cents } from '../money/money';
import { addMonths, daysBetween } from '../bills/dates';
import { dueDates } from '../recurring/dates';
import { historyMonths, remainingInCategory, spread, typicalMonth } from '../forecast/calc';
import { dailyPlan, type DailyPlan } from '../forecast/daily';
import { listAccounts, ownMoney, type Account } from './accounts';
import { listBills } from './bills';
import { cardOverview } from './cards';
import { listRecurring } from './recurring';

/** Algo que ya se sabe que va a entrar o salir antes de fin de mes. */
export interface KnownItem {
  date: string;
  name: string;
  /** Siempre positivo; `kind` dice si entra o sale. */
  amount: Cents;
  kind: 'income' | 'fixed' | 'bill' | 'card';
  categoryId: string | null;
  /** Si mueve tu efectivo o bancos. Un gasto fijo cargado a la tarjeta no, hasta que pagas la tarjeta. */
  ownMoney: boolean;
}

export interface CategoryForecast {
  categoryId: string;
  name: string;
  icon: string | null;
  /** Lo que sueles gastar al mes, con todas tus cuentas. */
  typical: Cents;
  /** Lo que llevas este mes. */
  spent: Cents;
  /** Lo que se espera al terminar el mes. */
  expected: Cents;
}

export interface MonthForecast {
  today: string;
  /** Último día del mes. */
  endDate: string;
  /** Efectivo y bancos hoy. */
  haveNow: Cents;
  /** Ingresos fijos que faltan. */
  incoming: Cents;
  /** Pagos fijos y recibos que faltan (los que salen de efectivo o bancos). */
  fixedOut: Cents;
  /** Pagos de tarjeta para no generar intereses que vencen este mes. */
  cardsOut: Cents;
  /** Gasto de todos los días que falta, según lo que sueles gastar. */
  dailyOut: Cents;
  /** Con cuánto llegarías a fin de mes. */
  end: Cents;
  /** Rango cuando tus gastos varían de un mes a otro (con 3 meses de historia o más). */
  low: Cents | null;
  high: Cents | null;
  /** Meses completos de historia usados para el promedio (0 a 6). Con menos de 2 solo cuenta lo seguro. */
  monthsOfData: number;
  items: KnownItem[];
  /** Recibos que vencen este mes pero que nunca has pagado, así que no sabemos cuánto llegan. */
  billsWithoutAmount: string[];
  categories: CategoryForecast[];
  /** Efectivo y bancos día por día hasta fin de mes, y si algún pago no alcanza. */
  plan: DailyPlan;
}

/** Con menos meses que estos, el promedio engaña y solo se usa lo que ya está programado. */
export const MIN_MONTHS = 2;

const isOwn = (a: Account | undefined) => !!a && a.type !== 'credit' && a.type !== 'loan';

export async function knownItems(db: Db, today: string, endDate: string, accounts: Account[]) {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const items: KnownItem[] = [];
  const billsWithoutAmount: string[] = [];

  for (const r of await listRecurring(db)) {
    if (!r.active) continue;
    for (const date of dueDates(r.nextDate, endDate, r.frequency, r.day)) {
      items.push({
        date,
        name: r.name,
        amount: r.amount,
        kind: r.kind === 'income' ? 'income' : 'fixed',
        categoryId: r.categoryId,
        ownMoney: isOwn(byId.get(r.accountId)),
      });
    }
  }

  const billCategories = new Map(
    (await db.query<{ id: string; category_id: string | null }>('SELECT id, category_id FROM bills')).map((b) => [b.id, b.category_id]),
  );
  for (const b of await listBills(db, today)) {
    if (b.nextDue > endDate) continue;
    if (b.lastAmount === null) {
      billsWithoutAmount.push(b.name);
      continue;
    }
    items.push({
      date: b.nextDue < today ? today : b.nextDue,
      name: b.name,
      amount: b.lastAmount,
      kind: 'bill',
      categoryId: billCategories.get(b.id) ?? null,
      // Sin cuenta elegida, lo normal es pagarlo con efectivo o el banco.
      ownMoney: b.accountId ? isOwn(byId.get(b.accountId)) : true,
    });
  }

  for (const a of accounts) {
    if (a.type !== 'credit') continue;
    const s = (await cardOverview(db, a.id, today))?.statement;
    if (!s || s.remaining <= 0 || s.dueDate > endDate) continue;
    items.push({
      date: s.dueDate < today ? today : s.dueDate,
      name: `Pago de ${a.name}`,
      amount: s.remaining,
      kind: 'card',
      categoryId: null,
      ownMoney: true,
    });
  }

  items.sort((x, y) => x.date.localeCompare(y.date) || x.name.localeCompare(y.name));
  return { items, billsWithoutAmount };
}

interface SpendRow {
  categoryId: string;
  name: string;
  icon: string | null;
  month: string;
  own: number;
  spent: number;
}

/**
 * ¿Con cuánto llegas a fin de mes? Junta lo seguro (Pagos e Ingresos Fijos, recibos y tarjetas)
 * con lo que sueles gastar por categoría en los últimos meses. Los ingresos solo cuentan si son fijos.
 */
export async function forecastMonth(db: Db, today: string): Promise<MonthForecast> {
  const month = today.slice(0, 7);
  const endDate = addMonths(today, 0, 31);
  const accounts = await listAccounts(db);
  const haveNow = ownMoney(accounts);
  const { items, billsWithoutAmount } = await knownItems(db, today, endDate, accounts);

  const [first] = await db.query<{ first: string | null }>('SELECT MIN(date) AS first FROM transactions');
  const history = historyMonths(month, first?.first ?? null);
  const monthsOfData = history.length;
  const useHistory = monthsOfData >= MIN_MONTHS;

  const rows = await db.query<SpendRow>(
    `SELECT c.id AS categoryId, c.name, c.icon, substr(t.date, 1, 7) AS month,
            CASE WHEN a.type IN ('credit', 'loan') THEN 0 ELSE 1 END AS own,
            -SUM(t.amount) AS spent
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       JOIN accounts a ON a.id = t.account_id
      WHERE c.kind = 'expense' AND t.date >= ? AND t.date <= ?
      GROUP BY c.id, month, own`,
    [`${history[0] ?? month}-01`, today],
  );

  // Por categoría: gasto de cada mes de historia y de este mes, con todas las cuentas y solo con las propias.
  type Acc = { name: string; icon: string | null; all: Map<string, number>; own: Map<string, number> };
  const cats = new Map<string, Acc>();
  for (const r of rows) {
    const c = cats.get(r.categoryId) ?? { name: r.name, icon: r.icon, all: new Map(), own: new Map() };
    c.all.set(r.month, (c.all.get(r.month) ?? 0) + r.spent);
    if (r.own) c.own.set(r.month, (c.own.get(r.month) ?? 0) + r.spent);
    cats.set(r.categoryId, c);
  }
  const knownBy = (categoryId: string, ownOnly: boolean) =>
    items
      .filter((i) => i.categoryId === categoryId && i.kind !== 'income' && (!ownOnly || i.ownMoney))
      .reduce((s, i) => s + i.amount, 0);
  // Categorías que solo tienen algo programado todavía no aparecen en `rows`.
  const names = new Map(
    (await db.query<{ id: string; name: string; icon: string | null }>("SELECT id, name, icon FROM categories WHERE kind = 'expense'")).map(
      (c) => [c.id, c],
    ),
  );
  for (const i of items) {
    if (i.categoryId && i.kind !== 'income' && !cats.has(i.categoryId)) {
      const n = names.get(i.categoryId);
      if (n) cats.set(i.categoryId, { name: n.name, icon: n.icon, all: new Map(), own: new Map() });
    }
  }

  const series = (m: Map<string, number>) => history.map((h) => m.get(h) ?? 0);
  let dailyOut = 0;
  const categories: CategoryForecast[] = [];
  for (const [categoryId, c] of cats) {
    const typicalOwn = useHistory ? typicalMonth(series(c.own)) : 0;
    const knownOwn = knownBy(categoryId, true);
    dailyOut += remainingInCategory(typicalOwn, c.own.get(month) ?? 0, knownOwn) - knownOwn;

    const typical = useHistory ? typicalMonth(series(c.all)) : 0;
    const spent = c.all.get(month) ?? 0;
    const expected = spent + remainingInCategory(typical, spent, knownBy(categoryId, false));
    if (typical > 0 || spent > 0 || expected > 0) {
      categories.push({ categoryId, name: c.name, icon: c.icon, typical, spent, expected });
    }
  }
  categories.sort((a, b) => b.expected - a.expected || a.name.localeCompare(b.name));

  const sum = (pred: (i: KnownItem) => boolean) => items.filter((i) => i.ownMoney && pred(i)).reduce((s, i) => s + i.amount, 0);
  const incoming = sum((i) => i.kind === 'income');
  const fixedOut = sum((i) => i.kind === 'fixed' || i.kind === 'bill');
  const cardsOut = sum((i) => i.kind === 'card');
  const end = haveNow + incoming - fixedOut - cardsOut - dailyOut;

  let low: Cents | null = null;
  let high: Cents | null = null;
  if (monthsOfData >= 3) {
    const totals = history.map((h) => [...cats.values()].reduce((s, c) => s + (c.own.get(h) ?? 0), 0));
    const daysInMonth = Number(endDate.slice(8, 10));
    const left = (daysBetween(today, endDate) + 1) / daysInMonth;
    const width = Math.round(spread(totals) * left);
    if (width > 0) {
      low = end - width;
      high = end + width;
    }
  }

  const plan = dailyPlan(
    haveNow,
    today,
    endDate,
    items.filter((i) => i.ownMoney).map((i) => ({ date: i.date, name: i.name, amount: i.kind === 'income' ? i.amount : -i.amount })),
    dailyOut,
  );

  return {
    today, endDate, haveNow, incoming, fixedOut, cardsOut, dailyOut, end, low, high,
    monthsOfData, items, billsWithoutAmount, categories, plan,
  };
}
