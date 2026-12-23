/** Pruebas de qué cuentas se usan más para cada cosa. */
import { expect, it } from 'vitest';
import { migrate } from '../db/migrations';
import { openMemoryDb } from '../db/node';
import { seedIfEmpty } from '../db/seed';
import { accountUsage, addAccount, listAccounts } from './accounts';
import { listCategories } from './categories';
import { addExpense, addIncome, addTransfer } from './transactions';

it('cuenta por separado gastos, ingresos y cada lado de un paso entre cuentas, solo de los últimos 90 días', async () => {
  const db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  const cash = (await listAccounts(db))[0]!.id;
  const bank = await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 0 });
  const food = (await listCategories(db, 'expense'))[0]!.id;
  const salary = (await listCategories(db, 'income'))[0]!.id;
  for (const date of ['2026-12-01', '2026-12-02', '2026-01-02']) await addExpense(db, { accountId: cash, categoryId: food, amount: 100, date });
  await addExpense(db, { accountId: bank, categoryId: food, amount: 100, date: '2026-12-03' });
  await addIncome(db, { accountId: bank, categoryId: salary, amount: 100, date: '2026-12-15' });
  await addTransfer(db, { fromAccountId: bank, toAccountId: cash, amount: 100, date: '2026-12-15' });

  const usage = async (use: Parameters<typeof accountUsage>[1]) => Object.fromEntries(await accountUsage(db, use, '2026-12-23'));
  expect(await usage('expense')).toEqual({ [cash]: 2, [bank]: 1 });
  expect(await usage('income')).toEqual({ [bank]: 1 });
  expect(await usage('transferFrom')).toEqual({ [bank]: 1 });
  expect(await usage('transferTo')).toEqual({ [cash]: 1 });
});
