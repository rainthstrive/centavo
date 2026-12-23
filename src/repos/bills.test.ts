import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { addAccount, listAccounts } from './accounts';
import { addBill, archiveBill, listBills, listPayments, payBill, restoreBill, suggestedBillAccount, undoPayment } from './bills';
import { spendByCategory } from './transactions';

let db: Db;
let accountId: string;
const today = '2026-12-11';

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  accountId = (await listAccounts(db))[0]!.id;
});

describe('recibos', () => {
  it('ordena del más urgente al menos urgente y marca su estado', async () => {
    await addBill(db, { kind: 'internet', name: 'Internet', dueDay: 28, frequencyMonths: 1 }, today);
    await addBill(db, { kind: 'electricity', name: 'Luz (CFE)', dueDay: 13, frequencyMonths: 2 }, today);
    await addBill(db, { kind: 'water', name: 'Agua', dueDay: 5, frequencyMonths: 1 }, today);

    const bills = await listBills(db, today);
    expect(bills.map((b) => [b.name, b.nextDue, b.status])).toEqual([
      ['Luz (CFE)', '2026-12-13', 'soon'],
      ['Internet', '2026-12-28', 'later'],
      ['Agua', '2027-01-05', 'later'],
    ]);

    const later = await listBills(db, '2026-12-14');
    expect(later[0]).toMatchObject({ name: 'Luz (CFE)', status: 'overdue', days: -1 });
  });

  it('al pagar registra el gasto en su categoría y pasa al siguiente periodo', async () => {
    const id = await addBill(db, { kind: 'electricity', name: 'Luz (CFE)', dueDay: 13, frequencyMonths: 2 }, today);
    await payBill(db, { billId: id, amount: 45_000, accountId, paidDate: today });

    const [bill] = await listBills(db, today);
    expect(bill).toMatchObject({ nextDue: '2027-02-13', lastAmount: 45_000, status: 'later' });
    expect(await spendByCategory(db, '2026-12')).toEqual([expect.objectContaining({ name: 'Luz (CFE)', spent: 45_000 })]);
    expect((await listAccounts(db))[0]!.balance).toBe(-45_000);
    expect(await listPayments(db, id)).toEqual([
      expect.objectContaining({ dueDate: '2026-12-13', amount: 45_000, paidDate: today }),
    ]);
  });

  it('deshacer un pago quita el gasto y el recibo vuelve a quedar pendiente', async () => {
    const id = await addBill(db, { kind: 'gas', name: 'Gas', dueDay: 15, frequencyMonths: 1 }, today);
    const paymentId = await payBill(db, { billId: id, amount: 60_000, accountId, paidDate: today });
    await undoPayment(db, paymentId);

    const [bill] = await listBills(db, today);
    expect(bill).toMatchObject({ nextDue: '2026-12-15', lastAmount: null });
    expect(await spendByCategory(db, '2026-12')).toEqual([]);
    expect((await listAccounts(db))[0]!.balance).toBe(0);
  });

  it('archivar oculta el recibo sin borrar su historial', async () => {
    const id = await addBill(db, { kind: 'phone', name: 'Celular', dueDay: 1, frequencyMonths: 1 }, today);
    await payBill(db, { billId: id, amount: 20_000, accountId, paidDate: today });
    await archiveBill(db, id);
    expect(await listBills(db, today)).toEqual([]);
    expect(await listPayments(db, id)).toHaveLength(1);
    await restoreBill(db, id);
    expect(await listBills(db, today)).toHaveLength(1);
  });

  it('rechaza importes inválidos y días fuera de rango', async () => {
    const id = await addBill(db, { kind: 'water', name: 'Agua', dueDay: 5, frequencyMonths: 1 }, today);
    await expect(payBill(db, { billId: id, amount: 0, accountId, paidDate: today })).rejects.toThrow();
    await expect(addBill(db, { kind: 'water', name: 'Agua', dueDay: 32, frequencyMonths: 1 }, today)).rejects.toThrow();
  });
});

describe('suggestedBillAccount', () => {
  it('propone la cuenta del recibo y luego la del último pago', async () => {
    const bank = await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 0 });
    const id = await addBill(db, { kind: 'water', name: 'Agua', dueDay: 15, frequencyMonths: 1, accountId }, today);
    expect(await suggestedBillAccount(db, id)).toBe(accountId);
    const payment = await payBill(db, { billId: id, amount: 200_00, accountId: bank, paidDate: today });
    expect(await suggestedBillAccount(db, id)).toBe(bank);
    await undoPayment(db, payment);
    expect(await suggestedBillAccount(db, id)).toBe(accountId);
  });
});
