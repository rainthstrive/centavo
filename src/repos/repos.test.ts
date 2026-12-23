import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate, migrations } from '../db/migrations';
import { defaultCategories, seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { listAccounts } from './accounts';
import { listCategories } from './categories';
import { addExpense, deleteTransaction, listMovements, spendByCategory } from './transactions';

let db: Db;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
});

describe('migraciones', () => {
  it('dejan la base en la última versión y son idempotentes', async () => {
    expect(await migrate(db)).toBe(migrations.length);
    const [row] = await db.query<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(migrations.length);
  });
});

describe('lista de todos los movimientos', () => {
  it('no recorre la tabla entera por cada movimiento', async () => {
    // Se captura la consulta real de `listMovements` para revisar cómo la resuelve SQLite.
    let sql = '';
    await listMovements({ ...db, query: async (q) => ((sql = q), []) }, null);
    const plan = await db.query<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`);
    // La única tabla que se recorre completa es la de movimientos (`t`), una vez.
    expect(plan.map((p) => p.detail).filter((d) => d.startsWith('SCAN'))).toEqual([expect.stringMatching(/^SCAN t\b/)]);
  });
});

describe('datos iniciales', () => {
  it('crea categorías mexicanas y una cuenta de efectivo una sola vez', async () => {
    await seedIfEmpty(db);
    const expense = await listCategories(db, 'expense');
    const income = await listCategories(db, 'income');
    expect(expense.length + income.length).toBe(defaultCategories.length);
    expect(expense.map((c) => c.name)).toContain('Luz (CFE)');
    const accounts = await listAccounts(db);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ name: 'Efectivo', balance: 0, currency: 'MXN' });
  });
});

describe('gastos', () => {
  it('descuenta el gasto del saldo y lo suma a su categoría del mes', async () => {
    const [account] = await listAccounts(db);
    const categories = await listCategories(db, 'expense');
    const super_ = categories.find((c) => c.name === 'Súper y despensa');
    const cfe = categories.find((c) => c.name === 'Luz (CFE)');
    await addExpense(db, { accountId: account!.id, categoryId: super_!.id, amount: 85050, date: '2026-12-05' });
    await addExpense(db, { accountId: account!.id, categoryId: super_!.id, amount: 1000, date: '2026-12-09' });
    await addExpense(db, { accountId: account!.id, categoryId: cfe!.id, amount: 45000, date: '2026-12-10' });
    await addExpense(db, { accountId: account!.id, categoryId: cfe!.id, amount: 99900, date: '2026-11-30' });

    const [after] = await listAccounts(db);
    expect(after!.balance).toBe(-(85050 + 1000 + 45000 + 99900));

    const december = await spendByCategory(db, '2026-12');
    expect(december).toEqual([
      expect.objectContaining({ name: super_!.name, spent: 86050 }),
      expect.objectContaining({ name: cfe!.name, spent: 45000 }),
    ]);
  });

  it('rechaza importes en cero o negativos', async () => {
    const [account] = await listAccounts(db);
    const [cat] = await listCategories(db, 'expense');
    await expect(addExpense(db, { accountId: account!.id, categoryId: cat!.id, amount: 0, date: '2026-12-01' })).rejects.toThrow();
  });

  it('permite deshacer un gasto', async () => {
    const [account] = await listAccounts(db);
    const [cat] = await listCategories(db, 'expense');
    const id = await addExpense(db, { accountId: account!.id, categoryId: cat!.id, amount: 500, date: '2026-12-01' });
    await deleteTransaction(db, id);
    const [after] = await listAccounts(db);
    expect(after!.balance).toBe(0);
  });
});
