import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { listAccounts } from './accounts';
import { listMovements } from './transactions';
import { addDeduction, deleteDeduction, getTaxYear, listDeductions, markFiled, markRefundPaid, saveSalary, undoRefund, unmarkFiled, } from './taxes';
import { exportData, restoreData } from '../backup/backup';
let db;
beforeEach(async () => {
    db = openMemoryDb();
    await migrate(db);
    await seedIfEmpty(db);
});
describe('impuestos', () => {
    it('guarda lo de la constancia y lo lee igual', async () => {
        expect(await getTaxYear(db, 2026)).toMatchObject({ taxable: 0, refundStatus: 'none' });
        await saveSalary(db, 2026, { taxable: 300_000_00, exempt: 10_000_00, withheld: 41_000_00, leftJob: true });
        expect(await getTaxYear(db, 2026)).toMatchObject({ taxable: 300_000_00, exempt: 10_000_00, withheld: 41_000_00, leftJob: true, multipleEmployers: false });
        await expect(saveSalary(db, 2026, { taxable: -1, exempt: 0, withheld: 0 })).rejects.toThrow();
    });
    it('deducciones por año, con el año tomado de la fecha', async () => {
        await addDeduction(db, { kind: 'medical', amount: 1_500_00, date: '2026-03-10', description: 'Dentista', paidCash: true });
        await addDeduction(db, { kind: 'tuition', amount: 3_000_00, date: '2026-08-01', student: 'Ana', level: 'primaria' });
        const old = await addDeduction(db, { kind: 'retirement', amount: 100_00, date: '2025-12-31' });
        const list = await listDeductions(db, 2026);
        expect(list.map((d) => d.kind)).toEqual(['tuition', 'medical']);
        expect(list[1]).toMatchObject({ paidCash: true, description: 'Dentista' });
        await deleteDeduction(db, old);
        expect(await listDeductions(db, 2025)).toHaveLength(0);
    });
    it('declaración presentada, devolución depositada como ingreso y deshacer', async () => {
        await markFiled(db, 2026, '2027-04-10', 4_272_00);
        expect(await getTaxYear(db, 2026)).toMatchObject({ filedDate: '2027-04-10', refundStatus: 'waiting' });
        const accountId = (await listAccounts(db))[0].id;
        await markRefundPaid(db, 2026, { amount: 4_272_00, date: '2027-04-20', accountId });
        expect(await getTaxYear(db, 2026)).toMatchObject({ refundStatus: 'paid', refundAmount: 4_272_00 });
        const moves = await listMovements(db, '2027-04');
        expect(moves).toEqual([expect.objectContaining({ amount: 4_272_00, payee: 'Devolución SAT 2026', categoryName: 'Otros ingresos' })]);
        await undoRefund(db, 2026);
        expect(await listMovements(db, '2027-04')).toHaveLength(0);
        expect((await getTaxYear(db, 2026)).refundStatus).toBe('waiting');
        await unmarkFiled(db, 2026);
        expect(await getTaxYear(db, 2026)).toMatchObject({ filedDate: null, refundStatus: 'none' });
    });
    it('sin saldo a favor no hay devolución pendiente', async () => {
        await markFiled(db, 2026, '2027-04-10', -500_00);
        expect((await getTaxYear(db, 2026)).refundStatus).toBe('none');
    });
    it('entran en el respaldo', async () => {
        await saveSalary(db, 2026, { taxable: 1, exempt: 0, withheld: 0 });
        await addDeduction(db, { kind: 'donation', amount: 100, date: '2026-05-05' });
        const b = await exportData(db);
        await restoreData(db, await exportData(await emptyDb()));
        expect(await listDeductions(db, 2026)).toHaveLength(0);
        await restoreData(db, b);
        expect(await listDeductions(db, 2026)).toHaveLength(1);
        expect((await getTaxYear(db, 2026)).taxable).toBe(1);
    });
});
async function emptyDb() {
    const d = openMemoryDb();
    await migrate(d);
    return d;
}
