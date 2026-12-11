import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { listAccounts } from './accounts';
import { listCategories } from './categories';
import { budgetFor, budgetLevel, budgetOverview, removeBudget, setBudget } from './budgets';
import { addExpense } from './transactions';
let db;
let accountId;
let superId;
let comidaId;
let gasId;
beforeEach(async () => {
    db = openMemoryDb();
    await migrate(db);
    await seedIfEmpty(db);
    accountId = (await listAccounts(db))[0].id;
    const cats = await listCategories(db, 'expense');
    superId = cats.find((c) => c.name === 'Súper y despensa').id;
    comidaId = cats.find((c) => c.name === 'Comida fuera').id;
    gasId = cats.find((c) => c.name === 'Gas').id;
});
const spend = (categoryId, amount, date) => addExpense(db, { accountId, categoryId, amount, date });
describe('budgetLevel', () => {
    it('sin límite, bien, cerca (80 %) y pasado', () => {
        expect(budgetLevel(100, null)).toBe('none');
        expect(budgetLevel(79_99, 100_00)).toBe('ok');
        expect(budgetLevel(80_00, 100_00)).toBe('warning');
        expect(budgetLevel(100_00, 100_00)).toBe('warning');
        expect(budgetLevel(100_01, 100_00)).toBe('over');
    });
});
describe('presupuestos', () => {
    it('calcula gastado, restante y ordena primero lo urgente', async () => {
        await setBudget(db, superId, '2026-12', 4_000_00);
        await setBudget(db, comidaId, '2026-12', 1_000_00);
        await spend(superId, 3_500_00, '2026-12-03');
        await spend(comidaId, 1_200_00, '2026-12-05');
        await spend(gasId, 600_00, '2026-12-06');
        const lines = await budgetOverview(db, '2026-12');
        expect(lines.slice(0, 3).map((l) => [l.name, l.level, l.remaining])).toEqual([
            ['Comida fuera', 'over', -200_00],
            ['Súper y despensa', 'warning', 500_00],
            ['Gas', 'none', null],
        ]);
        expect(lines[1].ratio).toBeCloseTo(0.875);
    });
    it('el límite se repite los meses siguientes y un cambio aplica desde su mes', async () => {
        await setBudget(db, superId, '2026-11', 3_000_00);
        await setBudget(db, superId, '2027-01', 3_500_00);
        expect((await budgetFor(db, superId, '2026-10')).limit).toBeNull();
        expect((await budgetFor(db, superId, '2026-12')).limit).toBe(3_000_00);
        expect((await budgetFor(db, superId, '2027-03')).limit).toBe(3_500_00);
    });
    it('cambiar el límite el mismo mes lo reemplaza', async () => {
        await setBudget(db, superId, '2026-12', 3_000_00);
        await setBudget(db, superId, '2026-12', 2_500_00);
        expect((await budgetFor(db, superId, '2026-12')).limit).toBe(2_500_00);
    });
    it('quitar el límite aplica desde ese mes sin borrar meses anteriores', async () => {
        await setBudget(db, superId, '2026-11', 3_000_00);
        await removeBudget(db, superId, '2026-12');
        expect((await budgetFor(db, superId, '2026-11')).limit).toBe(3_000_00);
        expect((await budgetFor(db, superId, '2026-12'))).toMatchObject({ limit: null, level: 'none' });
    });
    it('solo cuenta gastos del mes pedido', async () => {
        await setBudget(db, superId, '2026-11', 1_000_00);
        await spend(superId, 900_00, '2026-11-30');
        await spend(superId, 100_00, '2026-12-01');
        expect((await budgetFor(db, superId, '2026-12'))).toMatchObject({ spent: 100_00, level: 'ok' });
    });
    it('rechaza límites negativos', async () => {
        await expect(setBudget(db, superId, '2026-12', -1)).rejects.toThrow();
    });
});
