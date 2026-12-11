import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { addAccount, listAccounts } from './accounts';
import { listCategories } from './categories';
import { budgetOverview, setBudget } from './budgets';
import { addExpense, addTransfer, deleteTransfer, listMovements, monthlyTotals, removeTransaction, restoreTransaction, spendByCategory, } from './transactions';
let db;
let cash;
let bank;
let card;
beforeEach(async () => {
    db = openMemoryDb();
    await migrate(db);
    await seedIfEmpty(db);
    cash = (await listAccounts(db))[0].id;
    bank = await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 10_000_00 });
    card = await addAccount(db, { name: 'Tarjeta', type: 'credit', openingBalance: 0 });
});
const balances = async () => Object.fromEntries((await listAccounts(db)).map((a) => [a.name, a.balance]));
describe('transferencias', () => {
    it('mueven saldo entre cuentas sin contar como gasto ni ingreso', async () => {
        const superId = (await listCategories(db, 'expense')).find((c) => c.name === 'Súper y despensa').id;
        await setBudget(db, superId, '2026-12', 1_000_00);
        await addExpense(db, { accountId: card, categoryId: superId, amount: 800_00, date: '2026-12-03' });
        await addTransfer(db, { fromAccountId: bank, toAccountId: cash, amount: 2_000_00, date: '2026-12-05' });
        await addTransfer(db, { fromAccountId: bank, toAccountId: card, amount: 800_00, date: '2026-12-20' });
        expect(await balances()).toEqual({ Efectivo: 2_000_00, Banco: 7_200_00, Tarjeta: 0 });
        expect((await monthlyTotals(db, '2026-12', 1))[0]).toMatchObject({ income: 0, expense: 800_00 });
        expect(await spendByCategory(db, '2026-12')).toEqual([expect.objectContaining({ spent: 800_00 })]);
        expect((await budgetOverview(db, '2026-12')).find((l) => l.categoryId === superId)?.spent).toBe(800_00);
    });
    it('cada mitad muestra la otra cuenta en los movimientos', async () => {
        await addTransfer(db, { fromAccountId: bank, toAccountId: cash, amount: 500_00, date: '2026-12-05' });
        const moves = await listMovements(db, '2026-12');
        expect(moves.map((m) => [m.accountName, m.amount, m.transferAccount]).sort()).toEqual([
            ['Banco', -500_00, 'Efectivo'],
            ['Efectivo', 500_00, 'Banco'],
        ]);
    });
    it('borrar una mitad borra las dos, y deshacer las regresa', async () => {
        await addTransfer(db, { fromAccountId: bank, toAccountId: cash, amount: 500_00, date: '2026-12-05' });
        const [one] = await listMovements(db, '2026-12');
        const rows = await removeTransaction(db, one.id);
        expect(rows).toHaveLength(2);
        expect(await balances()).toEqual({ Efectivo: 0, Banco: 10_000_00, Tarjeta: 0 });
        await restoreTransaction(db, rows);
        expect(await balances()).toEqual({ Efectivo: 500_00, Banco: 9_500_00, Tarjeta: 0 });
    });
    it('deshacer por id de transferencia y validaciones', async () => {
        const id = await addTransfer(db, { fromAccountId: bank, toAccountId: cash, amount: 1, date: '2026-12-05' });
        await deleteTransfer(db, id);
        expect(await listMovements(db, '2026-12')).toHaveLength(0);
        await expect(addTransfer(db, { fromAccountId: bank, toAccountId: bank, amount: 1, date: '2026-12-05' })).rejects.toThrow();
        await expect(addTransfer(db, { fromAccountId: bank, toAccountId: cash, amount: 0, date: '2026-12-05' })).rejects.toThrow();
    });
});
