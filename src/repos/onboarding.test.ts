import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { listAccounts } from './accounts';
import { addGoal } from './goals';
import { listRecurring } from './recurring';
import { onboardingStep, saveAccountsStep, saveSalaryStep, setOnboardingStep } from './onboarding';

let db: Db;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
});

describe('bienvenida', () => {
  it('sale al empezar de cero y recuerda en qué paso va', async () => {
    expect(await onboardingStep(db)).toBe(1);
    await saveAccountsStep(db, { cash: 500_00 });
    expect(await onboardingStep(db)).toBe(2);
    await setOnboardingStep(db, 'done');
    expect(await onboardingStep(db)).toBe('done');
  });

  it('no sale si ya hay datos (por ejemplo, un respaldo recuperado)', async () => {
    await addGoal(db, { name: 'Casa', kind: 'general', targetAmount: 100_00 });
    expect(await onboardingStep(db)).toBe('done');
    // y no vuelve a salir aunque se borre la meta
    await db.run('DELETE FROM goals');
    expect(await onboardingStep(db)).toBe('done');
  });

  it('paso 1: efectivo en la cuenta que ya existe, banco y tarjeta nuevas', async () => {
    await saveAccountsStep(db, {
      cash: 800_00,
      bank: { name: 'BBVA', balance: 12_000_00 },
      card: { name: 'Tarjeta oro', owed: 3_500_00, statementDay: 5, paymentDay: 25 },
    });
    const accounts = await listAccounts(db);
    expect(accounts.map((a) => [a.name, a.type, a.balance])).toEqual([
      ['Efectivo', 'cash', 800_00],
      ['BBVA', 'debit', 12_000_00],
      ['Tarjeta oro', 'credit', -3_500_00],
    ]);
    expect(accounts[2]).toMatchObject({ statementDay: 5, paymentDay: 25 });
  });

  it('paso 2: el sueldo queda como ingreso fijo quincenal', async () => {
    const [cash] = await listAccounts(db);
    await saveSalaryStep(db, { amount: 9_000_00, frequency: 'biweekly', day: 0, accountId: cash!.id }, '2026-12-11');
    const [r] = await listRecurring(db);
    expect(r).toMatchObject({ name: 'Sueldo', kind: 'income', amount: 9_000_00, nextDate: '2026-12-15', categoryName: 'Sueldo' });
    expect(await onboardingStep(db)).toBe(3);
  });
});
