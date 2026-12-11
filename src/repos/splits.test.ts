import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { listAccounts } from './accounts';
import { listCategories } from './categories';
import { addSplitExpense, deleteSplit, listMovements, removeTransaction, restoreTransaction, spendByCategory } from './transactions';
import { exportData, restoreData } from '../backup/backup';

let db: Db;
let cash: string;
const cat: Record<string, string> = {};

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  cash = (await listAccounts(db))[0]!.id;
  for (const c of await listCategories(db, 'expense')) cat[c.name] = c.id;
});

const ticket = () =>
  addSplitExpense(db, {
    accountId: cash,
    date: '2026-12-11',
    payee: 'Súper',
    parts: [
      { categoryId: cat['Súper y despensa']!, amount: 700_00 },
      { categoryId: cat['Salud y farmacia']!, amount: 200_00 },
      { categoryId: cat['Ropa']!, amount: 100_00 },
    ],
  });

describe('gastos divididos', () => {
  it('cada parte cuenta en su categoría y el saldo baja por el total', async () => {
    await ticket();
    const spend = Object.fromEntries((await spendByCategory(db, '2026-12')).map((r) => [r.name, r.spent]));
    expect(spend).toEqual({ 'Súper y despensa': 700_00, 'Salud y farmacia': 200_00, Ropa: 100_00 });
    expect((await listAccounts(db))[0]!.balance).toBe(-1_000_00);
    const moves = await listMovements(db, '2026-12');
    expect(moves.map((m) => [m.categoryName, m.payee, m.splitParts])).toEqual(
      expect.arrayContaining([['Súper y despensa', 'Súper', 3], ['Ropa', 'Súper', 3]]),
    );
  });

  it('borrar una parte borra el ticket completo y deshacer lo regresa igual', async () => {
    await ticket();
    const one = (await listMovements(db, '2026-12'))[0]!;
    const removed = await removeTransaction(db, one.id);
    expect(removed).toHaveLength(3);
    expect(await listMovements(db, '2026-12')).toEqual([]);
    await restoreTransaction(db, removed);
    const back = await listMovements(db, '2026-12');
    expect(back).toHaveLength(3);
    expect(back.every((m) => m.splitParts === 3)).toBe(true);
  });

  it('deshacer al guardar, validaciones y partes repetidas', async () => {
    const id = await ticket();
    await deleteSplit(db, id);
    expect(await listMovements(db, '2026-12')).toEqual([]);
    const s = cat['Súper y despensa']!;
    await expect(addSplitExpense(db, { accountId: cash, date: '2026-12-11', parts: [{ categoryId: s, amount: 100 }, { categoryId: s, amount: 50 }] })).rejects.toThrow(
      'al menos dos categorías',
    );
    await expect(addSplitExpense(db, { accountId: cash, date: '2026-12-11', parts: [{ categoryId: s, amount: 0 }, { categoryId: cat['Ropa']!, amount: 5 }] })).rejects.toThrow();
    await addSplitExpense(db, {
      accountId: cash, date: '2026-12-11',
      parts: [{ categoryId: s, amount: 100 }, { categoryId: cat['Ropa']!, amount: 50 }, { categoryId: s, amount: 25 }],
    });
    expect((await spendByCategory(db, '2026-12')).find((r) => r.categoryId === s)!.spent).toBe(125);
  });

  it('el respaldo conserva qué partes van juntas', async () => {
    await ticket();
    const b = await exportData(db);
    const other = openMemoryDb();
    await migrate(other);
    await restoreData(other, b);
    expect((await listMovements(other, '2026-12')).every((m) => m.splitParts === 3)).toBe(true);
  });
});
