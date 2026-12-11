import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { addAccount, archiveAccount, getAccount, listAccounts, restoreAccount, updateAccount } from './accounts';
import { listCategories } from './categories';
import { addExpense, addIncome, listMovements, monthlyTotals, removeTransaction, restoreTransaction, savingsRate, shiftMonth, } from './transactions';
import { addBill, payBill } from './bills';
let db;
let cash;
let sueldo;
let superId;
beforeEach(async () => {
    db = openMemoryDb();
    await migrate(db);
    await seedIfEmpty(db);
    cash = (await listAccounts(db))[0].id;
    sueldo = (await listCategories(db, 'income')).find((c) => c.name === 'Sueldo').id;
    superId = (await listCategories(db, 'expense')).find((c) => c.name === 'Súper y despensa').id;
});
describe('shiftMonth', () => {
    it('cruza años en ambos sentidos', () => {
        expect(shiftMonth('2026-12', 1)).toBe('2027-01');
        expect(shiftMonth('2026-01', -1)).toBe('2025-12');
        expect(shiftMonth('2026-12', -11)).toBe('2026-01');
        expect(shiftMonth('2026-05', 0)).toBe('2026-05');
    });
});
describe('ingresos', () => {
    it('suman al saldo y rechazan importes en cero', async () => {
        await addIncome(db, { accountId: cash, categoryId: sueldo, amount: 15_000_00, date: '2026-12-15' });
        expect((await listAccounts(db))[0].balance).toBe(15_000_00);
        await expect(addIncome(db, { accountId: cash, categoryId: sueldo, amount: 0, date: '2026-12-15' })).rejects.toThrow();
    });
});
describe('estadísticas', () => {
    it('totales por mes con meses vacíos y tasa de ahorro', async () => {
        await addIncome(db, { accountId: cash, categoryId: sueldo, amount: 20_000_00, date: '2026-12-15' });
        await addExpense(db, { accountId: cash, categoryId: superId, amount: 5_000_00, date: '2026-12-16' });
        await addExpense(db, { accountId: cash, categoryId: superId, amount: 1_000_00, date: '2026-10-02' });
        await addExpense(db, { accountId: cash, categoryId: superId, amount: 9_99, date: '2025-12-31' });
        const totals = await monthlyTotals(db, '2026-12', 3);
        expect(totals).toEqual([
            { month: '2026-10', income: 0, expense: 1_000_00 },
            { month: '2026-11', income: 0, expense: 0 },
            { month: '2026-12', income: 20_000_00, expense: 5_000_00 },
        ]);
        expect(savingsRate(totals[2])).toBe(0.75);
        expect(savingsRate(totals[0])).toBeNull();
        expect(savingsRate({ income: 100, expense: 150 })).toBe(-0.5);
        expect(await monthlyTotals(db, '2026-12', 12)).toHaveLength(12);
    });
    it('lista movimientos del mes y marca los pagos de recibos', async () => {
        await addIncome(db, { accountId: cash, categoryId: sueldo, amount: 100_00, date: '2026-12-01' });
        await addExpense(db, { accountId: cash, categoryId: superId, amount: 30_00, date: '2026-12-05' });
        const billId = await addBill(db, { name: 'Luz', kind: 'electricity', frequencyMonths: 2, dueDay: 10 }, '2026-12-01');
        await payBill(db, { billId, amount: 400_00, accountId: cash, paidDate: '2026-12-08' });
        const moves = await listMovements(db, '2026-12');
        expect(moves.map((m) => m.amount)).toEqual([-400_00, -30_00, 100_00]);
        expect(moves.map((m) => m.fromBill)).toEqual([true, false, false]);
        expect(moves[1]).toMatchObject({ categoryName: 'Súper y despensa', accountName: 'Efectivo' });
    });
    it('borrar un movimiento se puede deshacer', async () => {
        const id = await addExpense(db, { accountId: cash, categoryId: superId, amount: 30_00, date: '2026-12-05' });
        const rows = await removeTransaction(db, id);
        expect(await listMovements(db, '2026-12')).toHaveLength(0);
        await restoreTransaction(db, rows);
        expect(await listMovements(db, '2026-12')).toHaveLength(1);
        expect((await listAccounts(db))[0].balance).toBe(-30_00);
    });
});
describe('cuentas', () => {
    it('alta con saldo inicial, edición y archivo', async () => {
        const id = await addAccount(db, { name: ' BBVA nómina ', type: 'debit', openingBalance: 2_500_00 });
        const card = await addAccount(db, { name: 'Tarjeta', type: 'credit', openingBalance: -3_000_00 });
        await addExpense(db, { accountId: card, categoryId: superId, amount: 500_00, date: '2026-12-05' });
        expect((await listAccounts(db)).map((a) => [a.name, a.balance])).toEqual([
            ['Efectivo', 0],
            ['BBVA nómina', 2_500_00],
            ['Tarjeta', -3_500_00],
        ]);
        await updateAccount(db, id, { name: 'Banco', type: 'debit', openingBalance: 1_000_00 });
        expect(await getAccount(db, id)).toMatchObject({ name: 'Banco', balance: 1_000_00, archived: false });
        await archiveAccount(db, id);
        expect(await listAccounts(db)).toHaveLength(2);
        await restoreAccount(db, id);
        expect(await listAccounts(db)).toHaveLength(3);
        await expect(addAccount(db, { name: '  ', type: 'cash', openingBalance: 0 })).rejects.toThrow();
    });
    it('no deja archivar la última cuenta', async () => {
        await expect(archiveAccount(db, cash)).rejects.toThrow();
    });
});
