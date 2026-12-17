import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { addAccount } from './accounts';
import { addGoal } from './goals';
import { saveSalary } from './taxes';
import { addExpense } from './transactions';
import { getTools, setTool } from './tools';

let db: Db;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
});

describe('herramientas que se encienden', () => {
  it('quien empieza de cero tiene todo apagado (modo sencillo)', async () => {
    expect(await getTools(db)).toEqual({ forecast: false, goals: false, taxes: false, investments: false, csv: false });
  });

  it('lo que ya tiene datos sigue a la vista sin tocar nada', async () => {
    await addGoal(db, { name: 'Casa', kind: 'general', targetAmount: 100_00 });
    await addAccount(db, { name: 'CETES', type: 'investment', openingBalance: 5_000_00, investmentKind: 'cetes' });
    await saveSalary(db, 2026, { taxable: 300_000_00, exempt: 0, withheld: 40_000_00, multipleEmployers: false, leftJob: false });
    expect(await getTools(db)).toMatchObject({ goals: true, investments: true, taxes: true, forecast: false, csv: false });
  });

  it('la previsión se enciende sola con movimientos de 2 meses', async () => {
    const [cat] = await db.query<{ id: string }>("SELECT id FROM categories WHERE kind = 'expense' LIMIT 1");
    const [acc] = await db.query<{ id: string }>('SELECT id FROM accounts LIMIT 1');
    await addExpense(db, { amount: 100_00, categoryId: cat!.id, accountId: acc!.id, date: '2026-11-10' });
    expect((await getTools(db)).forecast).toBe(false);
    await addExpense(db, { amount: 100_00, categoryId: cat!.id, accountId: acc!.id, date: '2026-12-10' });
    expect((await getTools(db)).forecast).toBe(true);
  });

  it('lo que la persona elige gana y no borra nada', async () => {
    await addGoal(db, { name: 'Casa', kind: 'general', targetAmount: 100_00 });
    await setTool(db, 'goals', false);
    await setTool(db, 'csv', true);
    expect(await getTools(db)).toMatchObject({ goals: false, csv: true });
    const [row] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM goals');
    expect(row!.n).toBe(1);
  });
});
