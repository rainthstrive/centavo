import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import type { Db } from '../db/types';
import { addAccount } from './accounts';
import { addGoal, setInfonavitBalance } from './goals';
import { setValue } from './investments';
import { addExpense, addTransfer } from './transactions';
import { netWorth } from './wealth';

let db: Db;
const today = '2026-12-11';
const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
});

describe('patrimonio neto', () => {
  it('suma efectivo, bancos, inversiones e Infonavit, y resta tarjetas', async () => {
    await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 20_000_00 }, at('2026-10-01T12:00:00Z'));
    await addAccount(db, { name: 'Tarjeta', type: 'credit', openingBalance: -3_000_00 }, at('2026-10-01T12:00:00Z'));
    const cetes = await addAccount(db, { name: 'CETES', type: 'investment', openingBalance: 50_000_00, openedOn: '2025-12-01' }, at('2026-10-01T12:00:00Z'));
    await setValue(db, cetes, '2026-12-01', 54_000_00);
    const casa = await addGoal(db, { name: 'Casa', kind: 'home', homePrice: 1_500_000_00, downPaymentPct: 10, closingCostsPct: 6 });
    await setInfonavitBalance(db, casa, 80_000_00);

    const w = await netWorth(db, today);
    expect(w.now).toEqual({ cash: 20_000_00, investments: 54_000_00, retirement: 0, infonavit: 80_000_00, debts: 3_000_00, total: 151_000_00 });
  });

  it('mes a mes: gastar baja, ahorrar en una inversión no cambia y lo que gana sube', async () => {
    const bank = await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 20_000_00, openedOn: '2026-10-01' }, at('2026-10-01T12:00:00Z'));
    const cetes = await addAccount(db, { name: 'CETES', type: 'investment', openingBalance: 0 }, at('2026-10-01T12:00:00Z'));
    const card = await addAccount(db, { name: 'Tarjeta', type: 'credit', openingBalance: 0 }, at('2026-10-01T12:00:00Z'));
    const { listCategories } = await import('./categories');
    const { seedIfEmpty } = await import('../db/seed');
    await seedIfEmpty(db);
    const food = (await listCategories(db, 'expense'))[0]!.id;

    await addExpense(db, { accountId: card, categoryId: food, amount: 2_000_00, date: '2026-10-15' }); // octubre: −2,000
    await addTransfer(db, { fromAccountId: bank, toAccountId: cetes, amount: 10_000_00, date: '2026-11-05' }, at('2026-11-05T12:00:00Z')); // noviembre: igual
    await setValue(db, cetes, '2026-12-10', 10_300_00, at('2026-12-10T12:00:00Z')); // diciembre: +300

    const w = await netWorth(db, today);
    expect(w.history.map((p) => [p.month, p.total])).toEqual([
      ['2026-10', 18_000_00],
      ['2026-11', 18_000_00],
      ['2026-12', 18_300_00],
    ]);
    expect(w.change).toBe(300_00);
    expect(w.now.total).toBe(18_300_00); // cuadra con el último punto
  });

  it('agregar hoy una cuenta con saldo no cuenta como que subió o bajó', async () => {
    await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 5_000_00 }, at('2026-10-01T12:00:00Z'));
    await addAccount(db, { name: 'Tarjeta', type: 'credit', openingBalance: -2_500_00 }, at(`${today}T12:00:00Z`));
    const w = await netWorth(db, today);
    expect(w.history.map((p) => p.total)).toEqual([2_500_00, 2_500_00, 2_500_00]);
    expect(w.change).toBe(0);
  });

  it('sin datos viejos no hay cambio que mostrar', async () => {
    await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 1_000_00 }, at(`${today}T12:00:00Z`));
    const w = await netWorth(db, today);
    expect(w.history).toEqual([{ month: '2026-12', date: today, total: 1_000_00 }]);
    expect(w.change).toBeNull();
  });

  it('muestra como máximo 12 meses', async () => {
    await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 1_000_00 }, at('2020-01-01T12:00:00Z'));
    const w = await netWorth(db, today);
    expect(w.history).toHaveLength(12);
    expect(w.history[0]!.month).toBe('2026-01');
    expect(w.history[0]!.date).toBe('2026-01-31');
  });
});
