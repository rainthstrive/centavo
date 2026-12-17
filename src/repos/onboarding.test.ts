import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { addAccount, listAccounts } from './accounts';
import { addGoal } from './goals';
import { dismissSetupHint, onboardingStep, saveCashStep, savePurposeStep, setOnboardingStep, shouldSuggestSetup } from './onboarding';
import { getTools } from './tools';
import { addExpense } from './transactions';

let db: Db;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
});

describe('bienvenida', () => {
  it('sale al empezar de cero y recuerda en qué paso va', async () => {
    expect(await onboardingStep(db)).toBe(1);
    await savePurposeStep(db, ['spending']);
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

  it('paso 1: lo que elige enciende sus herramientas', async () => {
    await savePurposeStep(db, ['spending', 'saving']);
    expect(await getTools(db)).toMatchObject({ goals: true, taxes: false, investments: false, csv: false });
    expect(await onboardingStep(db)).toBe(2);
    await savePurposeStep(db, ['advanced']);
    expect(await getTools(db)).toMatchObject({ goals: false, taxes: true, investments: true });
  });

  it('paso 2: el efectivo va en la cuenta que ya existe; sin ahorrar, termina', async () => {
    await savePurposeStep(db, ['spending']);
    await saveCashStep(db, 800_00);
    const accounts = await listAccounts(db);
    expect(accounts.map((a) => [a.name, a.type, a.balance])).toEqual([['Efectivo', 'cash', 800_00]]);
    expect(await onboardingStep(db)).toBe('done');
  });

  it('paso 2: si eligió ahorrar, sigue la meta', async () => {
    await savePurposeStep(db, ['saving']);
    await saveCashStep(db, 0);
    expect(await onboardingStep(db)).toBe(3);
  });

  it('sugiere agregar banco o sueldo después de 3 gastos, hasta que diga que no', async () => {
    const [cat] = await db.query<{ id: string }>("SELECT id FROM categories WHERE kind = 'expense' LIMIT 1");
    const [cash] = await listAccounts(db);
    const spend = () => addExpense(db, { amount: 50_00, categoryId: cat!.id, accountId: cash!.id, date: '2026-12-10' });
    await spend();
    await spend();
    expect(await shouldSuggestSetup(db)).toBe(false);
    await spend();
    expect(await shouldSuggestSetup(db)).toBe(true);
    await dismissSetupHint(db);
    expect(await shouldSuggestSetup(db)).toBe(false);
  });

  it('no lo sugiere si ya tiene banco', async () => {
    const [cat] = await db.query<{ id: string }>("SELECT id FROM categories WHERE kind = 'expense' LIMIT 1");
    const [cash] = await listAccounts(db);
    for (let i = 0; i < 3; i++) await addExpense(db, { amount: 50_00, categoryId: cat!.id, accountId: cash!.id, date: '2026-12-10' });
    await addAccount(db, { name: 'BBVA', type: 'debit', openingBalance: 0 });
    expect(await shouldSuggestSetup(db)).toBe(false);
  });
});
