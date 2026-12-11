import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import type { Db } from '../db/types';
import { addAccount, archiveAccount } from './accounts';
import { addGoal, archiveGoal, contribute, getGoal, goalForInvestment, linkInvestment, unlinkInvestment } from './goals';
import { setValue } from './investments';
import { addTransfer } from './transactions';
import { exportData, restoreData } from '../backup/backup';

let db: Db;
let bank: string;
let cetes: string;
let ppr: string;
let casa: string;
let viaje: string;
const today = '2026-12-11';

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  bank = await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 100_000_00 });
  cetes = await addAccount(db, { name: 'CETES', type: 'investment', investmentKind: 'cetes', openingBalance: 40_000_00 });
  ppr = await addAccount(db, { name: 'PPR', type: 'investment', investmentKind: 'ppr', openingBalance: 30_000_00 });
  casa = await addGoal(db, { name: 'Casa', kind: 'home', homePrice: 1_000_000_00, downPaymentPct: 10, closingCostsPct: 6 });
  viaje = await addGoal(db, { name: 'Viaje', kind: 'general', targetAmount: 50_000_00 });
});

describe('metas con inversiones', () => {
  it('lo que valen las inversiones cuenta en lo que llevas, y se separa lo que no se puede sacar', async () => {
    await contribute(db, casa, 5_000_00, '2026-12-01');
    await setValue(db, cetes, '2026-12-10', 42_000_00);
    await linkInvestment(db, casa, cetes);
    await linkInvestment(db, casa, ppr);
    const g = (await getGoal(db, casa, today))!;
    expect(g.invested).toBe(72_000_00);
    expect(g.locked).toBe(30_000_00);
    expect(g.plan.saved).toBe(5_000_00 + 72_000_00);
    expect(g.investments.map((i) => [i.name, i.value, i.locked])).toEqual([
      ['CETES', 42_000_00, false],
      ['PPR', 30_000_00, true],
    ]);
  });

  it('una inversión es para una sola meta: ligarla a otra la cambia', async () => {
    expect(await linkInvestment(db, casa, cetes)).toBeNull();
    expect(await linkInvestment(db, viaje, cetes)).toBe(casa);
    expect((await getGoal(db, casa, today))!.invested).toBe(0);
    expect((await getGoal(db, viaje, today))!.invested).toBe(40_000_00);
    expect(await goalForInvestment(db, cetes)).toEqual({ id: viaje, name: 'Viaje' });
    await unlinkInvestment(db, cetes);
    expect((await getGoal(db, viaje, today))!.invested).toBe(0);
    expect(await goalForInvestment(db, cetes)).toBeNull();
  });

  it('meter dinero a la inversión cuenta para el ritmo de ahorro', async () => {
    await linkInvestment(db, viaje, cetes);
    await addTransfer(db, { fromAccountId: bank, toAccountId: cetes, amount: 3_000_00, date: '2026-11-15' });
    await addTransfer(db, { fromAccountId: bank, toAccountId: cetes, amount: 3_000_00, date: '2026-12-01' });
    const g = (await getGoal(db, viaje, today))!;
    expect(g.pacePerMonth).toBe(2_000_00);
    expect(g.plan.saved).toBe(46_000_00);
  });

  it('solo se ligan inversiones; una inversión quitada deja de contar', async () => {
    await expect(linkInvestment(db, casa, bank)).rejects.toThrow('Solo se pueden ligar inversiones');
    await linkInvestment(db, viaje, cetes);
    await archiveAccount(db, cetes);
    expect((await getGoal(db, viaje, today))!.invested).toBe(0);
  });

  it('una meta archivada no aparece como dueña de la inversión', async () => {
    await linkInvestment(db, viaje, cetes);
    await archiveGoal(db, viaje);
    expect(await goalForInvestment(db, cetes)).toBeNull();
  });

  it('las ligas viajan en el respaldo', async () => {
    await linkInvestment(db, viaje, cetes);
    const other = openMemoryDb();
    await migrate(other);
    await restoreData(other, await exportData(db));
    expect((await getGoal(other, viaje, today))!.invested).toBe(40_000_00);
  });
});
