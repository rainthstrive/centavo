import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { exportData, restoreData } from '../backup/backup';
import { listAccounts } from './accounts';
import { listCategories } from './categories';
import { lastCategoryFor, recentPayees, recentTags, spendByTag, topPayees } from './labels';
import { addExpense, addIncome, listMovements, removeTransaction, restoreTransaction } from './transactions';

let db: Db;
let cash: string;
let cat: (name: string) => string;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  cash = (await listAccounts(db))[0]!.id;
  const all = [...(await listCategories(db, 'expense')), ...(await listCategories(db, 'income'))];
  cat = (name) => all.find((c) => c.name === name)!.id;
});

const at = (s: number) => new Date(Date.UTC(2026, 11, 1, 12, 0, s));

describe('comercios y etiquetas', () => {
  it('sugiere la categoría de la última vez en ese comercio, sin importar mayúsculas', async () => {
    await addExpense(db, { accountId: cash, categoryId: cat('Comida fuera'), amount: 50_00, date: '2026-12-01', payee: 'OXXO' }, at(1));
    await addExpense(db, { accountId: cash, categoryId: cat('Súper y despensa'), amount: 80_00, date: '2026-12-03', payee: '  oxxo ' }, at(2));
    await addExpense(db, { accountId: cash, categoryId: cat('Salud y farmacia'), amount: 200_00, date: '2026-12-02', payee: 'Farmacia' }, at(3));
    expect(await lastCategoryFor(db, 'Oxxo', 'expense')).toBe(cat('Súper y despensa'));
    expect(await lastCategoryFor(db, 'Nuevo', 'expense')).toBeNull();
    expect(await lastCategoryFor(db, 'OXXO', 'income')).toBeNull();
    expect(await recentPayees(db, 'expense')).toEqual(['Farmacia', 'oxxo']);
    expect(await recentPayees(db, 'income')).toEqual([]);
  });

  it('suma por etiqueta y por comercio; solo gastos del mes', async () => {
    await addExpense(db, { accountId: cash, categoryId: cat('Comida fuera'), amount: 300_00, date: '2026-12-05', payee: 'Mariscos', tag: 'Vacaciones' }, at(1));
    await addExpense(db, { accountId: cash, categoryId: cat('Transporte y gasolina'), amount: 900_00, date: '2026-12-06', tag: 'vacaciones' }, at(2));
    await addExpense(db, { accountId: cash, categoryId: cat('Comida fuera'), amount: 100_00, date: '2026-11-30', tag: 'Vacaciones' }, at(3));
    await addIncome(db, { accountId: cash, categoryId: cat('Otros ingresos'), amount: 500_00, date: '2026-12-07', tag: 'Vacaciones' }, at(4));
    expect(await spendByTag(db, '2026-12')).toEqual([{ label: 'Vacaciones', spent: 1_200_00, count: 2 }]);
    expect(await topPayees(db, '2026-12')).toEqual([{ label: 'Mariscos', spent: 300_00, count: 1 }]);
    expect(await recentTags(db)).toEqual(['Vacaciones']);
  });

  it('la etiqueta sobrevive a deshacer un borrado y al respaldo', async () => {
    const id = await addExpense(db, { accountId: cash, categoryId: cat('Ropa'), amount: 700_00, date: '2026-12-08', payee: 'Liverpool', tag: 'Boda' });
    await restoreTransaction(db, await removeTransaction(db, id));
    expect((await listMovements(db, '2026-12'))[0]).toMatchObject({ payee: 'Liverpool', tag: 'Boda' });
    const backup = await exportData(db);
    const other = openMemoryDb();
    await migrate(other);
    await restoreData(other, backup);
    expect((await listMovements(other, '2026-12'))[0]).toMatchObject({ tag: 'Boda' });
  });

  it('vacío no guarda nada', async () => {
    await addExpense(db, { accountId: cash, categoryId: cat('Ropa'), amount: 1_00, date: '2026-12-08', payee: '   ', tag: '' });
    expect((await listMovements(db, '2026-12'))[0]).toMatchObject({ payee: null, tag: null });
  });
});
