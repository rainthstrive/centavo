import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { addAccount } from './accounts';
import { listCategories } from './categories';
import { addExpense, addIncome, addTransfer } from './transactions';
import { addRecurring } from './recurring';
import { addBill, payBill } from './bills';
import { forecastChecks, forecastMonth, rememberForecast } from './forecast';
import { hitRate, shiftMonth } from '../forecast/calc';

let db: Db;
let bank: string;
let card: string;
const cat: Record<string, string> = {};
const today = '2026-12-11';

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  bank = await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 20_000_00 }, new Date('2026-08-01T12:00:00Z'));
  card = await addAccount(db, { name: 'Tarjeta', type: 'credit', openingBalance: 0, statementDay: 5, paymentDay: 25 }, new Date('2026-08-01T12:00:00Z'));
  for (const c of [...(await listCategories(db, 'expense')), ...(await listCategories(db, 'income'))]) cat[c.name] = c.id;
});

const spend = (name: string, amount: number, date: string, accountId = bank) =>
  addExpense(db, { accountId, categoryId: cat[name]!, amount, date });

describe('predicción de fin de mes', () => {
  it('sin historia solo cuenta lo seguro: fijos, recibos y tarjeta', async () => {
    await addRecurring(db, { kind: 'income', name: 'Nómina', amount: 10_000_00, accountId: bank, categoryId: cat['Sueldo']!, frequency: 'biweekly', day: 0 }, '2026-12-12');
    await addRecurring(db, { kind: 'expense', name: 'Renta', amount: 6_000_00, accountId: bank, categoryId: cat['Renta o hipoteca']!, frequency: 'monthly', day: 20 }, '2026-12-12');
    await addRecurring(db, { kind: 'expense', name: 'Streaming', amount: 200_00, accountId: card, categoryId: cat['Entretenimiento']!, frequency: 'monthly', day: 15 }, '2026-12-12');
    const luz = await addBill(db, { kind: 'electricity', name: 'Luz', dueDay: 14, frequencyMonths: 1 }, '2026-11-01');
    await payBill(db, { billId: luz, amount: 500_00, accountId: bank, paidDate: '2026-11-14' });
    await addBill(db, { kind: 'water', name: 'Agua', dueDay: 28, frequencyMonths: 1 }, today);
    await spend('Súper y despensa', 3_000_00, '2026-11-28', card); // entra al corte del 5 de diciembre

    const f = await forecastMonth(db, today);
    expect(f.monthsOfData).toBe(0);
    expect(f.haveNow).toBe(19_500_00);
    expect(f.incoming).toBe(20_000_00); // 15 y 31
    expect(f.fixedOut).toBe(6_500_00); // renta y luz; el streaming va a la tarjeta
    expect(f.cardsOut).toBe(3_000_00);
    expect(f.dailyOut).toBe(0);
    expect(f.end).toBe(19_500_00 + 20_000_00 - 6_500_00 - 3_000_00);
    expect(f.low).toBeNull();
    expect(f.plan.lowest).toEqual({ date: '2026-12-14', balance: 19_000_00 });
    expect(f.plan.shortfall).toBeNull();
    expect(f.plan.days.at(-1)!.balance).toBe(f.end);
    expect(f.monthNet).toBe(10_500_00); // empezó diciembre con 19,500 y terminaría con 30,000
    expect(f.season).toBeNull();
    expect(f.billsWithoutAmount).toEqual(['Agua']);
    expect(f.items.map((i) => [i.date, i.name, i.kind, i.ownMoney])).toEqual([
      ['2026-12-14', 'Luz', 'bill', true],
      ['2026-12-15', 'Nómina', 'income', true],
      ['2026-12-15', 'Streaming', 'fixed', false],
      ['2026-12-20', 'Renta', 'fixed', true],
      ['2026-12-25', 'Pago de Tarjeta', 'card', true],
      ['2026-12-31', 'Nómina', 'income', true],
    ]);
  });

  it('con historia suma lo que sueles gastar y no cuenta dos veces lo fijo', async () => {
    for (const m of ['09', '10', '11']) {
      await addIncome(db, { accountId: bank, categoryId: cat['Sueldo']!, amount: 10_000_00, date: `2026-${m}-01` });
      await spend('Súper y despensa', 4_000_00, `2026-${m}-03`);
      await spend('Renta o hipoteca', 6_000_00, `2026-${m}-20`);
    }
    await spend('Comida fuera', 900_00, '2026-10-10');
    await spend('Comida fuera', 1_200_00, '2026-11-10');
    await spend('Súper y despensa', 1_500_00, '2026-12-05');
    await addRecurring(db, { kind: 'expense', name: 'Renta', amount: 6_000_00, accountId: bank, categoryId: cat['Renta o hipoteca']!, frequency: 'monthly', day: 20 }, '2026-12-12');

    const f = await forecastMonth(db, today);
    expect(f.monthsOfData).toBe(3);
    expect(f.fixedOut).toBe(6_000_00);
    // súper: suele 4,000, lleva 1,500 → faltan 2,500. Comida fuera: (0 + 2·900 + 3·1,200)/6 = 900. Renta: ya está en fijos.
    expect(f.dailyOut).toBe(2_500_00 + 900_00);
    expect(f.end).toBe(f.haveNow - 6_000_00 - 3_400_00);
    expect(f.low).not.toBeNull();
    expect(f.low!).toBeLessThan(f.end);
    expect(f.high! - f.end).toBe(f.end - f.low!);
    const superF = f.categories.find((c) => c.name === 'Súper y despensa')!;
    expect(superF).toMatchObject({ typical: 4_000_00, spent: 1_500_00, expected: 4_000_00 });
    expect(f.categories[0]!.name).toBe('Renta o hipoteca');
  });

  it('si ya gastaste más de lo normal, no resta nada extra en esa categoría', async () => {
    for (const m of ['10', '11']) await spend('Súper y despensa', 2_000_00, `2026-${m}-03`);
    await spend('Súper y despensa', 3_000_00, '2026-12-02');
    const f = await forecastMonth(db, today);
    expect(f.monthsOfData).toBe(2);
    expect(f.dailyOut).toBe(0);
    expect(f.low).toBeNull(); // con 2 meses todavía no hay rango
  });

  it('avisa si la renta no alcanza antes de la nómina', async () => {
    await addRecurring(db, { kind: 'expense', name: 'Renta', amount: 25_000_00, accountId: bank, categoryId: cat['Renta o hipoteca']!, frequency: 'monthly', day: 14 }, '2026-12-12');
    await addRecurring(db, { kind: 'income', name: 'Nómina', amount: 10_000_00, accountId: bank, categoryId: cat['Sueldo']!, frequency: 'biweekly', day: 0 }, '2026-12-12');
    const f = await forecastMonth(db, today);
    expect(f.plan.shortfall).toEqual({ date: '2026-12-14', names: ['Renta'], missing: 5_000_00 });
    expect(f.end).toBe(20_000_00 - 25_000_00 + 20_000_00);
  });

  it('temporadas: espera lo del mismo mes del año pasado y avisa del aguinaldo', async () => {
    for (let i = 12; i >= 1; i--) {
      const m = shiftMonth('2026-12', -i);
      await addIncome(db, { accountId: bank, categoryId: cat['Sueldo']!, amount: 10_000_00, date: `${m}-01` });
      await spend('Ropa', m === '2025-12' ? 3_000_00 : 800_00, `${m}-10`);
    }
    await addIncome(db, { accountId: bank, categoryId: cat['Aguinaldo']!, amount: 15_000_00, date: '2025-12-15' });
    const f = await forecastMonth(db, today);
    expect(f.season).toEqual({
      month: '2025-12',
      expenses: [{ name: 'Ropa', lastYear: 3_000_00, typical: 800_00 }],
      extraIncome: [{ name: 'Aguinaldo', amount: 15_000_00 }],
    });
    expect(f.categories.find((c) => c.name === 'Ropa')!.expected).toBe(3_000_00);
    expect(f.dailyOut).toBe(3_000_00);
  });

  it('guarda la primera predicción del mes y luego dice qué tanto acertó', async () => {
    for (const m of ['09', '10', '11']) {
      await spend('Súper y despensa', 4_000_00, `2026-${m}-03`);
    }
    await spend('Comida fuera', 1_000_00, '2026-11-20');
    const nov = await forecastMonth(db, '2026-11-01');
    expect(nov.monthsOfData).toBe(2);
    await rememberForecast(db, nov);
    await rememberForecast(db, { ...nov, categories: [] }); // la segunda no cambia la primera
    await rememberForecast(db, await forecastMonth(db, today));

    const checks = await forecastChecks(db, today);
    expect(checks).toEqual([
      { month: '2026-11', madeOn: '2026-11-01', predicted: 4_000_00, actual: 5_000_00, hit: hitRate(4_000_00, 5_000_00) },
    ]);
    expect(checks[0]!.hit).toBe(80);
  });

  it('las inversiones no cuentan como efectivo, y pasarles dinero cuenta como ahorro', async () => {
    const cetes = await addAccount(db, { name: 'CETES', type: 'investment', investmentKind: 'cetes', openingBalance: 50_000_00 }, new Date('2026-08-01T12:00:00Z'));
    await addTransfer(db, { fromAccountId: bank, toAccountId: cetes, amount: 5_000_00, date: '2026-12-03' });
    const f = await forecastMonth(db, today);
    expect(f.haveNow).toBe(15_000_00); // solo el banco: 20,000 − 5,000
    expect(f.end).toBe(15_000_00);
    expect(f.monthNet).toBe(0); // los 5,000 se ahorraron, no se gastaron
  });
});
