import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { addAccount, listAccounts } from './accounts';
import { addBill, getBill, listPayments, payBill, undoPayment } from './bills';
import { cardOverview, setMsi } from './cards';
import { listCategories } from './categories';
import { getTaxYear, markFiled, markRefundPaid } from './taxes';
import {
  addExpense,
  addIncome,
  addSplitExpense,
  addTransfer,
  getEditableMovement,
  listMovements,
  spendByCategory,
  undoMovementUpdate,
  updateMovement,
} from './transactions';

let db: Db;
let cash: string;
let card: string;
const cat: Record<string, string> = {};

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  cash = (await listAccounts(db))[0]!.id;
  card = await addAccount(db, { name: 'Tarjeta', type: 'credit', openingBalance: 0, statementDay: 10, paymentDay: 30 });
  for (const kind of ['expense', 'income'] as const) for (const c of await listCategories(db, kind)) cat[c.name] = c.id;
});

const dump = () => db.query('SELECT * FROM transactions ORDER BY id');
const balance = async (id: string) => (await listAccounts(db)).find((a) => a.id === id)!.balance;
const spend = async (month: string) => Object.fromEntries((await spendByCategory(db, month)).map((r) => [r.name, r.spent]));
const groceries = () => addExpense(db, { accountId: cash, categoryId: cat['Súper y despensa']!, amount: 150_00, date: '2026-12-11', payee: 'Súper' });

describe('editar un movimiento', () => {
  it('cambia cantidad, categoría, cuenta, fecha, lugar y etiqueta, y deshacer lo deja igual que antes', async () => {
    const id = await groceries();
    const before = await dump();
    const undo = await updateMovement(db, id, {
      accountId: card,
      date: '2026-11-30',
      payee: '  Farmacia ',
      tag: 'Gripa',
      parts: [{ categoryId: cat['Salud y farmacia']!, amount: 85_50 }],
    });
    expect(undo.ids).toEqual([id]);
    expect(await listMovements(db, '2026-12')).toEqual([]);
    expect((await listMovements(db, '2026-11'))[0]).toMatchObject({ id, amount: -85_50, payee: 'Farmacia', tag: 'Gripa', accountName: 'Tarjeta' });
    expect([await balance(cash), await balance(card)]).toEqual([0, -85_50]);

    await undoMovementUpdate(db, undo);
    expect(await dump()).toEqual(before);
  });

  it('un ingreso sigue siendo ingreso', async () => {
    const id = await addIncome(db, { accountId: cash, categoryId: cat['Otros ingresos']!, amount: 100_00, date: '2026-12-01' });
    await updateMovement(db, id, { accountId: cash, date: '2026-12-01', parts: [{ categoryId: cat['Otros ingresos']!, amount: 300_00 }] });
    expect(await balance(cash)).toBe(300_00);
  });

  it('conserva completa una descripción larga del banco si no se tocó', async () => {
    const id = await groceries();
    const long = 'COMPRA '.repeat(20).trim();
    await db.run('UPDATE transactions SET payee = ? WHERE id = ?', [long, id]);
    await updateMovement(db, id, { accountId: cash, date: '2026-12-11', payee: long, parts: [{ categoryId: cat['Ropa']!, amount: 1_00 }] });
    expect((await getEditableMovement(db, id))?.payee).toBe(long);
  });

  it('se puede dividir, cambiar sus partes y volver a juntar', async () => {
    const id = await groceries();
    const before = await dump();
    const base = { accountId: cash, date: '2026-12-11', payee: 'Súper' };
    const split = await updateMovement(db, id, {
      ...base,
      parts: [{ categoryId: cat['Súper y despensa']!, amount: 100_00 }, { categoryId: cat['Ropa']!, amount: 50_00 }],
    });
    expect(split.ids[0]).toBe(id);
    expect(await spend('2026-12')).toEqual({ 'Súper y despensa': 100_00, Ropa: 50_00 });
    // Se abre igual desde cualquiera de sus partes.
    expect((await getEditableMovement(db, split.ids[1]!))?.parts.map((p) => p.amount)).toEqual([100_00, 50_00]);

    const joined = await updateMovement(db, split.ids[1]!, { ...base, parts: [{ categoryId: cat['Ropa']!, amount: 200_00 }] });
    expect(joined.ids).toEqual([id]);
    expect((await listMovements(db, '2026-12')).map((m) => [m.amount, m.splitParts])).toEqual([[-200_00, null]]);

    await undoMovementUpdate(db, joined);
    expect(await spend('2026-12')).toEqual({ 'Súper y despensa': 100_00, Ropa: 50_00 });
    await undoMovementUpdate(db, split);
    expect(await dump()).toEqual(before);
  });

  it('las partes de la misma categoría se juntan', async () => {
    const splitId = await addSplitExpense(db, {
      accountId: cash,
      date: '2026-12-11',
      parts: [{ categoryId: cat['Ropa']!, amount: 10_00 }, { categoryId: cat['Agua']!, amount: 20_00 }],
    });
    const [row] = await db.query<{ id: string }>('SELECT id FROM transactions WHERE split_id = ?', [splitId]);
    await updateMovement(db, row!.id, {
      accountId: cash,
      date: '2026-12-11',
      parts: [{ categoryId: cat['Ropa']!, amount: 10_00 }, { categoryId: cat['Ropa']!, amount: 20_00 }],
    });
    expect((await listMovements(db, '2026-12')).map((m) => [m.amount, m.splitParts])).toEqual([[-30_00, null]]);
  });

  it('cambia o quita los meses sin intereses, y deshacer los regresa', async () => {
    const id = await addExpense(db, { accountId: card, categoryId: cat['Ropa']!, amount: 1200_00, date: '2026-12-11' });
    await setMsi(db, id, 12);
    const months = async () => (await cardOverview(db, card, '2026-12-20'))!.msi.map((m) => m.months);
    const same = { accountId: card, date: '2026-12-11', parts: [{ categoryId: cat['Ropa']!, amount: 1200_00 }] };
    await updateMovement(db, id, { ...same, msiMonths: 6 });
    expect(await months()).toEqual([6]);
    const undo = await updateMovement(db, id, { ...same, msiMonths: null });
    expect(await months()).toEqual([]);
    await undoMovementUpdate(db, undo);
    expect(await months()).toEqual([6]);
  });

  it('el pago de un recibo se corrige también en el recibo, y no se divide', async () => {
    const billId = await addBill(db, { kind: 'water', name: 'Agua', dueDay: 15, frequencyMonths: 1 }, '2026-12-01');
    const paymentId = await payBill(db, { billId, amount: 100_00, accountId: cash, paidDate: '2026-12-10' });
    const id = (await listMovements(db, '2026-12'))[0]!.id;
    expect((await getEditableMovement(db, id))?.fromBill).toBe(true);
    const undo = await updateMovement(db, id, { accountId: cash, date: '2026-12-09', parts: [{ categoryId: cat['Agua']!, amount: 130_00 }] });
    expect((await listPayments(db, billId))[0]).toMatchObject({ amount: 130_00, paidDate: '2026-12-09' });
    expect((await getBill(db, billId, '2026-12-11'))?.lastAmount).toBe(130_00);
    await expect(
      updateMovement(db, id, {
        accountId: cash,
        date: '2026-12-09',
        parts: [{ categoryId: cat['Agua']!, amount: 1_00 }, { categoryId: cat['Ropa']!, amount: 1_00 }],
      }),
    ).rejects.toThrow();
    await undoMovementUpdate(db, undo);
    expect((await listPayments(db, billId))[0]).toMatchObject({ amount: 100_00, paidDate: '2026-12-10' });
    await undoPayment(db, paymentId);
    expect(await dump()).toEqual([]);
  });

  it('la devolución del SAT se corrige también en Mis impuestos', async () => {
    await markFiled(db, 2025, '2026-04-10', 500_00);
    await markRefundPaid(db, 2025, { amount: 500_00, date: '2026-05-01', accountId: cash });
    const m = (await listMovements(db, '2026-05'))[0]!;
    await updateMovement(db, m.id, { accountId: cash, date: '2026-05-02', parts: [{ categoryId: m.categoryId!, amount: 480_00 }] });
    expect(await getTaxYear(db, 2025)).toMatchObject({ refundAmount: 480_00, refundDate: '2026-05-02' });
  });

  it('no edita dinero pasado entre cuentas ni acepta datos inválidos', async () => {
    await addTransfer(db, { fromAccountId: cash, toAccountId: card, amount: 10_00, date: '2026-12-01' });
    const transfer = (await listMovements(db, '2026-12'))[0]!;
    const ok = { accountId: cash, date: '2026-12-01', parts: [{ categoryId: cat['Ropa']!, amount: 1_00 }] };
    expect(await getEditableMovement(db, transfer.id)).toBeUndefined();
    await expect(updateMovement(db, transfer.id, ok)).rejects.toThrow();
    const id = await groceries();
    await expect(updateMovement(db, id, { ...ok, parts: [{ categoryId: cat['Ropa']!, amount: 0 }] })).rejects.toThrow();
    await expect(updateMovement(db, id, { ...ok, date: '' })).rejects.toThrow();
    await expect(updateMovement(db, 'no-existe', ok)).rejects.toThrow();
  });
});
