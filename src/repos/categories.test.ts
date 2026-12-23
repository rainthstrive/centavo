import { beforeEach, describe, expect, it } from 'vitest';
import { applyImport, planImport } from '../csv/movements';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { exportData, restoreData } from '../backup/backup';
import { listAccounts } from './accounts';
import { addBill } from './bills';
import { budgetOverview } from './budgets';
import { addCategory, categoryIdByBaseName, getCategory, listCategories, setCategoryArchived, updateCategory } from './categories';
import { lastCategoryFor } from './labels';
import { addExpense, listMovements } from './transactions';

let db: Db;
let cash: string;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  cash = (await listAccounts(db))[0]!.id;
});

const idOf = async (name: string) => (await listCategories(db, 'expense', { includeArchived: true })).find((c) => c.name === name)!.id;

describe('categorías propias', () => {
  it('una nueva sale al final y se puede usar', async () => {
    const id = await addCategory(db, 'expense', { name: '  Mascotas ', icon: '🐶' });
    expect((await listCategories(db, 'expense')).at(-1)).toMatchObject({ id, name: 'Mascotas', icon: '🐶', archived: false });
    await addExpense(db, { accountId: cash, categoryId: id, amount: 100_00, date: '2026-12-01' });
    expect((await budgetOverview(db, '2026-12'))[0]).toMatchObject({ name: 'Mascotas', spent: 100_00 });
  });

  it('no acepta nombres vacíos ni repetidos, aunque cambien las mayúsculas', async () => {
    await expect(addCategory(db, 'expense', { name: '  ', icon: '🐶' })).rejects.toThrow('Escribe un nombre');
    await addCategory(db, 'expense', { name: 'Útiles', icon: '✏️' });
    await expect(addCategory(db, 'expense', { name: 'ÚTILES', icon: '✏️' })).rejects.toThrow('Ya tienes');
    await setCategoryArchived(db, await idOf('Ropa'), true);
    await expect(addCategory(db, 'expense', { name: 'ropa', icon: '👕' })).rejects.toThrow('escondida');
    // En ingresos sí se puede repetir un nombre de gastos.
    await addCategory(db, 'income', { name: 'Ropa', icon: '👕' });
  });

  it('renombrar cambia lo ya anotado, y recibos y banco la siguen encontrando', async () => {
    const light = await idOf('Luz (CFE)');
    const other = await idOf('Otros gastos');
    await addExpense(db, { accountId: cash, categoryId: light, amount: 300_00, date: '2026-12-01' });
    await updateCategory(db, light, { name: 'Electricidad', icon: '⚡' });
    await updateCategory(db, light, { name: 'La luz', icon: '⚡' });
    await updateCategory(db, other, { name: 'Varios', icon: '📦' });
    expect((await listMovements(db, '2026-12'))[0]).toMatchObject({ categoryName: 'La luz', icon: '⚡' });
    expect(await categoryIdByBaseName(db, 'expense', 'Luz (CFE)')).toBe(light);

    await addBill(db, { kind: 'electricity', name: 'CFE', dueDay: 10, frequencyMonths: 2 }, '2026-12-01');
    expect(await db.query('SELECT category_id FROM bills')).toEqual([{ category_id: light }]);

    const plan = await planImport(db, 'Fecha,Importe\n02/12/2026,-50', cash);
    await applyImport(db, plan.rows);
    expect((await listMovements(db, '2026-12')).some((m) => m.categoryName === 'Varios')).toBe(true);
  });

  it('esconderla la quita al anotar, sin tocar lo anotado', async () => {
    const id = await idOf('Ropa');
    await addExpense(db, { accountId: cash, categoryId: id, amount: 200_00, date: '2026-12-01', payee: 'Zara' });
    expect(await lastCategoryFor(db, 'Zara', 'expense')).toBe(id);
    await setCategoryArchived(db, id, true);
    expect((await listCategories(db, 'expense')).some((c) => c.id === id)).toBe(false);
    expect(await lastCategoryFor(db, 'Zara', 'expense')).toBeNull();
    expect((await budgetOverview(db, '2026-12')).some((l) => l.categoryId === id)).toBe(true);
    expect((await budgetOverview(db, '2026-11')).some((l) => l.categoryId === id)).toBe(false);
    await setCategoryArchived(db, id, false);
    expect((await listCategories(db, 'expense')).some((c) => c.id === id)).toBe(true);
  });

  it('siempre queda una a la vista', async () => {
    const [first, ...rest] = await listCategories(db, 'income');
    for (const c of rest) await setCategoryArchived(db, c.id, true);
    await expect(setCategoryArchived(db, first!.id, true)).rejects.toThrow('al menos una');
  });

  it('viajan en el respaldo', async () => {
    const id = await addCategory(db, 'expense', { name: 'Mascotas', icon: '🐶' });
    await setCategoryArchived(db, id, true);
    const target = openMemoryDb();
    await migrate(target);
    await seedIfEmpty(target);
    await restoreData(target, await exportData(db));
    expect(await getCategory(target, id)).toMatchObject({ name: 'Mascotas', archived: true });
  });
});
