import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { addAccount, listAccounts } from '../repos/accounts';
import { listCategories } from '../repos/categories';
import { addExpense, listMovements } from '../repos/transactions';
import { addBill, payBill, listBills } from '../repos/bills';
import { setBudget, budgetOverview } from '../repos/budgets';
import { addGoal, contribute, listGoals } from '../repos/goals';
import { BackupError, backupDue, exportData, markBackedUp, parseBackup, restoreData, summarize } from './backup';
import { decryptText, encryptText, isEncrypted } from './crypto';
let db;
async function fill(target) {
    const cash = (await listAccounts(target))[0].id;
    const superId = (await listCategories(target, 'expense')).find((c) => c.name === 'Súper y despensa').id;
    await addAccount(target, { name: 'Banco', type: 'debit', openingBalance: 1_000_00 });
    await addExpense(target, { accountId: cash, categoryId: superId, amount: 250_00, date: '2026-12-05', note: 'Soriana' });
    const billId = await addBill(target, { name: 'Luz', kind: 'electricity', frequencyMonths: 2, dueDay: 10 }, '2026-12-01');
    await payBill(target, { billId, amount: 400_00, accountId: cash, paidDate: '2026-12-08' });
    await setBudget(target, superId, '2026-12', 4_000_00);
    const goal = await addGoal(target, { name: 'Casa', kind: 'home', homePrice: 1_500_000_00, downPaymentPct: 10, closingCostsPct: 6 });
    await contribute(target, goal, 5_000_00, '2026-12-01');
}
beforeEach(async () => {
    db = openMemoryDb();
    await migrate(db);
    await seedIfEmpty(db);
});
describe('respaldo', () => {
    it('exporta y restaura todo en otra base, sin perder nada', async () => {
        await fill(db);
        const backup = JSON.parse(JSON.stringify(await exportData(db, new Date('2026-12-11T12:00:00Z'))));
        expect(summarize(parseBackup(backup))).toMatchObject({ transactions: 2, accounts: 2, bills: 1, goals: 1 });
        const other = openMemoryDb();
        await migrate(other);
        await seedIfEmpty(other);
        await restoreData(other, parseBackup(backup));
        expect(await listAccounts(other)).toEqual(await listAccounts(db));
        expect(await listMovements(other, '2026-12')).toEqual(await listMovements(db, '2026-12'));
        expect(await listBills(other, '2026-12-11')).toEqual(await listBills(db, '2026-12-11'));
        expect(await budgetOverview(other, '2026-12')).toEqual(await budgetOverview(db, '2026-12'));
        expect(await listGoals(other, '2026-12-11')).toEqual(await listGoals(db, '2026-12-11'));
    });
    it('restaurar reemplaza los datos actuales', async () => {
        const empty = await exportData(db);
        await fill(db);
        await restoreData(db, empty);
        expect(await listMovements(db, '2026-12')).toHaveLength(0);
        expect(await listAccounts(db)).toHaveLength(1);
    });
    it('si algo falla no cambia nada', async () => {
        await fill(db);
        const bad = await exportData(db);
        bad.tables.transactions.push({ id: 'x', account_id: 'a', date: '2026-12-01' }); // falta amount (NOT NULL)
        await expect(restoreData(db, bad)).rejects.toThrow();
        expect(await listMovements(db, '2026-12')).toHaveLength(2);
    });
    it('ignora columnas desconocidas y rechaza archivos ajenos o de una versión más nueva', async () => {
        const b = await exportData(db);
        b.tables.accounts[0]['nombre; DROP TABLE accounts'] = 'x';
        await restoreData(db, b);
        expect(await listAccounts(db)).toHaveLength(1);
        expect(() => parseBackup({ hola: 1 })).toThrow(BackupError);
        expect(() => parseBackup({ ...b, schemaVersion: 999 })).toThrow(expect.objectContaining({ reason: 'newer' }));
        expect(() => parseBackup({ ...b, tables: { evil: [] } })).toThrow(expect.objectContaining({ reason: 'corrupt' }));
        expect(() => parseBackup({ ...b, tables: { accounts: [{ id: { x: 1 } }] } })).toThrow(BackupError);
    });
    it('recuerda respaldar cada semana, solo si hay datos', async () => {
        const now = new Date('2026-12-11T12:00:00Z');
        expect(await backupDue(db, now)).toEqual({ due: false, days: null });
        await fill(db);
        expect(await backupDue(db, now)).toEqual({ due: true, days: null });
        await markBackedUp(db, new Date('2026-12-08T12:00:00Z'));
        expect(await backupDue(db, now)).toEqual({ due: false, days: 3 });
        expect(await backupDue(db, new Date('2026-12-15T12:00:00Z'))).toEqual({ due: true, days: 7 });
    });
    it('la fecha del último respaldo no viaja en el archivo ni se pierde al restaurar', async () => {
        await markBackedUp(db, new Date('2026-12-08T12:00:00Z'));
        const b = await exportData(db);
        expect(b.tables.settings.some((r) => r.key === 'last_backup_at')).toBe(false);
        await restoreData(db, b);
        expect((await backupDue(db, new Date('2026-12-11T12:00:00Z'))).days).toBe(3);
    });
});
describe('cifrado del respaldo', () => {
    it('se abre con la contraseña correcta y falla con otra', async () => {
        const text = JSON.stringify(await exportData(db));
        const enc = await encryptText(text, 'casa propia 2030', 100_000);
        expect(isEncrypted(JSON.parse(JSON.stringify(enc)))).toBe(true);
        expect(enc.data).not.toContain('Efectivo');
        expect(await decryptText(enc, 'casa propia 2030')).toBe(text);
        await expect(decryptText(enc, 'otra')).rejects.toThrow();
    });
    it('no acepta archivos con un costo de contraseña absurdo', async () => {
        const enc = await encryptText('{}', 'x', 100_000);
        expect(isEncrypted({ ...enc, iterations: 1e12 })).toBe(false);
    });
});
