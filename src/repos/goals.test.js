import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { addGoal, archiveGoal, contribute, getGoal, listContributions, listGoals, restoreGoal, setInfonavitBalance, undoContribution, updateGoal, } from './goals';
let db;
const today = '2026-12-11';
beforeEach(async () => {
    db = openMemoryDb();
    await migrate(db);
});
describe('metas generales', () => {
    it('suma lo apartado y calcula cuánto apartar para llegar a tiempo', async () => {
        const id = await addGoal(db, { name: 'Fondo de emergencia', kind: 'general', targetAmount: 60_000_00, targetDate: '2027-12-11' });
        await contribute(db, id, 10_000_00, '2026-11-15');
        await contribute(db, id, 2_000_00, '2026-12-01');
        const [g] = await listGoals(db, today);
        expect(g.plan).toMatchObject({ saved: 12_000_00, remaining: 48_000_00, monthsLeft: 12, perMonth: 4_000_00, perFortnight: 2_000_00 });
        expect(g.pacePerMonth).toBe(4_000_00);
        expect(g.estimated).toBe('2027-12-01');
    });
    it('sacar dinero no puede dejar la meta en negativo y se puede deshacer', async () => {
        const id = await addGoal(db, { name: 'Viaje', kind: 'general', targetAmount: 20_000_00 });
        await contribute(db, id, 5_000_00, today);
        await expect(contribute(db, id, -6_000_00, today)).rejects.toThrow();
        const out = await contribute(db, id, -1_000_00, today);
        expect((await getGoal(db, id, today)).contributed).toBe(4_000_00);
        await undoContribution(db, out);
        expect((await getGoal(db, id, today)).contributed).toBe(5_000_00);
        expect(await listContributions(db, id)).toHaveLength(1);
    });
    it('archivar la quita de la lista sin perder sus movimientos', async () => {
        const id = await addGoal(db, { name: 'Viaje', kind: 'general', targetAmount: 20_000_00 });
        await contribute(db, id, 1_000_00, today);
        await archiveGoal(db, id);
        expect(await listGoals(db, today)).toEqual([]);
        await restoreGoal(db, id);
        expect((await listGoals(db, today))[0].contributed).toBe(1_000_00);
    });
    it('valida nombre e importe', async () => {
        await expect(addGoal(db, { name: ' ', kind: 'general', targetAmount: 1 })).rejects.toThrow();
        await expect(addGoal(db, { name: 'X', kind: 'general', targetAmount: 0 })).rejects.toThrow();
    });
});
describe('meta de casa', () => {
    it('la meta es enganche más gastos, y Infonavit cuenta como ahorrado', async () => {
        const id = await addGoal(db, {
            name: 'Mi casa',
            kind: 'home',
            homePrice: 2_000_000_00,
            downPaymentPct: 10,
            closingCostsPct: 6.5,
            targetDate: '2029-12-11',
        });
        await contribute(db, id, 50_000_00, today);
        await setInfonavitBalance(db, id, 80_000_00);
        const g = (await getGoal(db, id, today));
        expect(g.home).toMatchObject({ downPayment: 200_000_00, closingCosts: 130_000_00, loan: 1_800_000_00, closingCostsPct: 6.5 });
        expect(g.plan).toMatchObject({ target: 330_000_00, saved: 130_000_00, remaining: 200_000_00, monthsLeft: 36 });
        expect(g.plan.perMonth).toBe(Math.ceil(200_000_00 / 36));
    });
    it('se pueden cambiar precio y porcentajes', async () => {
        const id = await addGoal(db, { name: 'Casa', kind: 'home', homePrice: 1_000_000_00, downPaymentPct: 10, closingCostsPct: 5 });
        await updateGoal(db, id, { name: 'Casa', kind: 'home', homePrice: 1_500_000_00, downPaymentPct: 20, closingCostsPct: 5 });
        expect((await getGoal(db, id, today)).plan.target).toBe(375_000_00);
    });
    it('exige precio de la casa', async () => {
        await expect(addGoal(db, { name: 'Casa', kind: 'home' })).rejects.toThrow();
    });
});
