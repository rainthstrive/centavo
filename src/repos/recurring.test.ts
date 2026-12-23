import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate, migrations } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { listAccounts } from './accounts';
import { listCategories } from './categories';
import { deleteTransaction, listMovements } from './transactions';
import {
  addRecurring,
  deleteRecurring,
  getRecurring,
  listRecurring,
  runDueRecurring,
  setRecurringActive,
  updateRecurring,
} from './recurring';
import { exportData, restoreData } from '../backup/backup';

let db: Db;
let cash: string;
let sueldo: string;
let renta: string;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  cash = (await listAccounts(db))[0]!.id;
  sueldo = (await listCategories(db, 'income')).find((c) => c.name === 'Sueldo')!.id;
  renta = (await listCategories(db, 'expense')).find((c) => c.name === 'Renta o hipoteca')!.id;
});

const nomina = () => ({ kind: 'income' as const, name: 'Nómina', amount: 9_000_00, accountId: cash, categoryId: sueldo, frequency: 'biweekly' as const, day: 0 });
const rent = () => ({ kind: 'expense' as const, name: 'Renta', amount: 7_500_00, accountId: cash, categoryId: renta, frequency: 'monthly' as const, day: 1 });

describe('movimientos fijos', () => {
  it('registra lo que ya tocó, una sola vez, y avanza la siguiente fecha', async () => {
    await addRecurring(db, nomina(), '2026-11-20');
    await addRecurring(db, rent(), '2026-11-20');
    expect((await listRecurring(db)).map((r) => [r.name, r.nextDate])).toEqual([
      ['Nómina', '2026-11-30'],
      ['Renta', '2026-12-01'],
    ]);

    const runs = await runDueRecurring(db, '2026-12-15');
    expect(runs.map((r) => [r.name, r.date])).toEqual([
      ['Nómina', '2026-11-30'],
      ['Nómina', '2026-12-15'],
      ['Renta', '2026-12-01'],
    ]);
    expect(await runDueRecurring(db, '2026-12-15')).toEqual([]);
    expect((await getRecurring(db, runs[0]!.recurringId))!.nextDate).toBe('2026-12-31');

    const dec = await listMovements(db, '2026-12');
    expect(dec.map((m) => [m.payee, m.amount])).toEqual([
      ['Nómina', 9_000_00],
      ['Renta', -7_500_00],
    ]);
  });

  it('borrar lo registrado no lo vuelve a crear', async () => {
    await addRecurring(db, rent(), '2026-12-01');
    const [run] = await runDueRecurring(db, '2026-12-01');
    await deleteTransaction(db, run!.transactionId);
    expect(await runDueRecurring(db, '2026-12-01')).toEqual([]);
  });

  it('pausar y reanudar no registra lo de la pausa', async () => {
    const id = await addRecurring(db, rent(), '2026-10-01');
    await setRecurringActive(db, id, false, '2026-10-02');
    expect(await runDueRecurring(db, '2026-12-15')).toEqual([]);
    await setRecurringActive(db, id, true, '2026-12-15');
    expect((await getRecurring(db, id))!.nextDate).toBe('2027-01-01');
  });

  it('cambiar y borrar la regla; los movimientos se quedan; entra al respaldo', async () => {
    const id = await addRecurring(db, rent(), '2026-12-01');
    await runDueRecurring(db, '2026-12-01');
    await updateRecurring(db, id, { ...rent(), amount: 8_000_00, day: 5 }, '2026-12-02');
    expect(await getRecurring(db, id)).toMatchObject({ amount: 8_000_00, nextDate: '2026-12-05' });
    const b = await exportData(db);
    expect(b.tables.recurring).toHaveLength(1);
    await deleteRecurring(db, id);
    expect(await listRecurring(db)).toHaveLength(0);
    expect(await listMovements(db, '2026-12')).toHaveLength(1);
    await restoreData(db, b);
    expect(await listRecurring(db)).toHaveLength(1);
  });

  it('calendario de nómina: anota en sus fechas, se acaba y sigue al agregar más', async () => {
    const dates = ['2026-04-01', '2026-03-06', '2026-03-18'];
    const id = await addRecurring(db, { ...nomina(), frequency: 'calendar', dates }, '2026-03-10');
    expect(await getRecurring(db, id)).toMatchObject({ dates: [...dates].sort(), nextDate: '2026-03-18' });
    expect((await runDueRecurring(db, '2026-04-05')).map((r) => r.date)).toEqual(['2026-03-18', '2026-04-01']);
    expect((await getRecurring(db, id))!.nextDate).toBeNull();
    expect(await runDueRecurring(db, '2026-12-31')).toEqual([]);
    await setRecurringActive(db, id, false, '2026-12-31');
    await setRecurringActive(db, id, true, '2026-12-31');
    const b = await exportData(db);
    await restoreData(db, b);
    await updateRecurring(db, id, { ...nomina(), frequency: 'calendar', dates: ['2027-01-08'] }, '2026-12-31');
    expect((await getRecurring(db, id))!.nextDate).toBe('2027-01-08');
  });

  it('cada 14 días', async () => {
    await addRecurring(db, { ...nomina(), frequency: 'fortnightly', dates: ['2026-12-11'] }, '2026-12-12');
    expect((await runDueRecurring(db, '2027-01-10')).map((r) => r.date)).toEqual(['2026-12-25', '2027-01-08']);
  });

  it('cambiarlo o pausarlo el día de pago no lo anota dos veces', async () => {
    const s = { ...nomina(), frequency: 'calendar' as const, dates: ['2026-12-23', '2027-01-08'] };
    const id = await addRecurring(db, s, '2026-12-23');
    // Todavía no se anota lo de hoy: cambiarlo no lo salta.
    await updateRecurring(db, id, s, '2026-12-23');
    expect(await runDueRecurring(db, '2026-12-23')).toHaveLength(1);
    await updateRecurring(db, id, { ...s, amount: 9_500_00 }, '2026-12-23');
    await setRecurringActive(db, id, false, '2026-12-23');
    await setRecurringActive(db, id, true, '2026-12-23');
    expect(await runDueRecurring(db, '2026-12-23')).toEqual([]);
    expect((await getRecurring(db, id))!.nextDate).toBe('2027-01-08');
  });

  it('los fijos de una versión anterior se conservan al actualizar', async () => {
    const old = openMemoryDb();
    for (const sql of migrations.slice(0, 15)) await old.execute(sql);
    await old.execute('PRAGMA user_version = 15');
    await seedIfEmpty(old);
    await old.run(
      `INSERT INTO recurring (id, kind, name, amount, account_id, category_id, frequency, day, next_date, active, created_at)
       SELECT 'r1', 'income', 'Nómina', 900000, (SELECT id FROM accounts LIMIT 1), id, 'biweekly', 0, '2026-12-31', 0, 'x'
         FROM categories WHERE name = 'Sueldo'`,
    );
    await migrate(old);
    expect(await listRecurring(old)).toMatchObject([
      { id: 'r1', name: 'Nómina', amount: 9_000_00, frequency: 'biweekly', dates: [], nextDate: '2026-12-31', active: false },
    ]);
  });

  it('valida nombre, importe, día y fechas', async () => {
    await expect(addRecurring(db, { ...rent(), name: ' ' }, '2026-12-01')).rejects.toThrow();
    await expect(addRecurring(db, { ...rent(), amount: 0 }, '2026-12-01')).rejects.toThrow();
    await expect(addRecurring(db, { ...rent(), day: 0 }, '2026-12-01')).rejects.toThrow();
    await expect(addRecurring(db, { ...rent(), frequency: 'calendar', dates: [] }, '2026-12-01')).rejects.toThrow();
    await expect(addRecurring(db, { ...rent(), frequency: 'fortnightly', dates: ['2027-02-30'] }, '2026-12-01')).rejects.toThrow();
  });
});
