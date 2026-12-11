import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { listAccounts } from './accounts';
import { listCategories } from './categories';
import { deleteTransaction, listMovements } from './transactions';
import { addRecurring, deleteRecurring, getRecurring, listRecurring, runDueRecurring, setRecurringActive, updateRecurring, } from './recurring';
import { exportData, restoreData } from '../backup/backup';
let db;
let cash;
let sueldo;
let renta;
beforeEach(async () => {
    db = openMemoryDb();
    await migrate(db);
    await seedIfEmpty(db);
    cash = (await listAccounts(db))[0].id;
    sueldo = (await listCategories(db, 'income')).find((c) => c.name === 'Sueldo').id;
    renta = (await listCategories(db, 'expense')).find((c) => c.name === 'Renta o hipoteca').id;
});
const nomina = () => ({ kind: 'income', name: 'Nómina', amount: 9_000_00, accountId: cash, categoryId: sueldo, frequency: 'biweekly', day: 0 });
const rent = () => ({ kind: 'expense', name: 'Renta', amount: 7_500_00, accountId: cash, categoryId: renta, frequency: 'monthly', day: 1 });
describe('movimientos fijos', () => {
    it('registra lo que ya tocó, una sola vez, y avanza la siguiente fecha', async () => {
        await addRecurring(db, nomina(), '2026-11-20');
        await addRecurring(db, rent(), '2026-11-20');
        expect((await listRecurring(db)).map((r) => [r.name, r.nextDate])).toEqual([
            ['Nómina', '2026-11-30'],
            ['Renta', '2026-12-01'],
        ]);
        const runs = await runDueRecurring(db, '2026-12-15');
        expect(runs.map((r) => [r.name, r.date])).toEqual([
            ['Nómina', '2026-11-30'],
            ['Nómina', '2026-12-15'],
            ['Renta', '2026-12-01'],
        ]);
        expect(await runDueRecurring(db, '2026-12-15')).toEqual([]);
        expect((await getRecurring(db, runs[0].recurringId)).nextDate).toBe('2026-12-31');
        const dec = await listMovements(db, '2026-12');
        expect(dec.map((m) => [m.payee, m.amount])).toEqual([
            ['Nómina', 9_000_00],
            ['Renta', -7_500_00],
        ]);
    });
    it('borrar lo registrado no lo vuelve a crear', async () => {
        await addRecurring(db, rent(), '2026-12-01');
        const [run] = await runDueRecurring(db, '2026-12-01');
        await deleteTransaction(db, run.transactionId);
        expect(await runDueRecurring(db, '2026-12-01')).toEqual([]);
    });
    it('pausar y reanudar no registra lo de la pausa', async () => {
        const id = await addRecurring(db, rent(), '2026-10-01');
        await setRecurringActive(db, id, false, '2026-10-02');
        expect(await runDueRecurring(db, '2026-12-15')).toEqual([]);
        await setRecurringActive(db, id, true, '2026-12-15');
        expect((await getRecurring(db, id)).nextDate).toBe('2027-01-01');
    });
    it('cambiar y borrar la regla; los movimientos se quedan; entra al respaldo', async () => {
        const id = await addRecurring(db, rent(), '2026-12-01');
        await runDueRecurring(db, '2026-12-01');
        await updateRecurring(db, id, { ...rent(), amount: 8_000_00, day: 5 }, '2026-12-02');
        expect(await getRecurring(db, id)).toMatchObject({ amount: 8_000_00, nextDate: '2026-12-05' });
        const b = await exportData(db);
        expect(b.tables.recurring).toHaveLength(1);
        await deleteRecurring(db, id);
        expect(await listRecurring(db)).toHaveLength(0);
        expect(await listMovements(db, '2026-12')).toHaveLength(1);
        await restoreData(db, b);
        expect(await listRecurring(db)).toHaveLength(1);
    });
    it('valida nombre, importe y día', async () => {
        await expect(addRecurring(db, { ...rent(), name: ' ' }, '2026-12-01')).rejects.toThrow();
        await expect(addRecurring(db, { ...rent(), amount: 0 }, '2026-12-01')).rejects.toThrow();
        await expect(addRecurring(db, { ...rent(), day: 0 }, '2026-12-01')).rejects.toThrow();
    });
});
