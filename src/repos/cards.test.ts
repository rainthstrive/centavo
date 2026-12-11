import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { addAccount, getAccount, listAccounts, updateAccount } from './accounts';
import { listCategories } from './categories';
import { addExpense, addTransfer, removeTransaction, restoreTransaction } from './transactions';
import { cardOverview, setMsi } from './cards';
import { exportData, restoreData } from '../backup/backup';

let db: Db;
let bank: string;
let card: string;
let superId: string;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  bank = await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 50_000_00 });
  card = await addAccount(db, { name: 'Tarjeta', type: 'credit', openingBalance: 0, statementDay: 5, paymentDay: 25, creditLimit: 30_000_00 });
  superId = (await listCategories(db, 'expense'))[0]!.id;
});

const spend = (amount: number, date: string) => addExpense(db, { accountId: card, categoryId: superId, amount, date });

describe('tarjetas de crédito', () => {
  it('guarda corte, pago y límite solo en tarjetas', async () => {
    expect(await getAccount(db, card)).toMatchObject({ statementDay: 5, paymentDay: 25, creditLimit: 30_000_00 });
    await updateAccount(db, bank, { name: 'Banco', type: 'debit', openingBalance: 0, statementDay: 5 });
    expect((await getAccount(db, bank))!.statementDay).toBeNull();
    await expect(addAccount(db, { name: 'X', type: 'credit', openingBalance: 0, statementDay: 40 })).rejects.toThrow();
  });

  it('pago para no generar intereses con compras a meses y abonos', async () => {
    const tv = await spend(12_000_00, '2026-09-10');
    await setMsi(db, tv, 12);
    await spend(3_000_00, '2026-11-20');
    await spend(500_00, '2026-12-07'); // después del corte del 5 de diciembre
    await addTransfer(db, { fromAccountId: bank, toAccountId: card, amount: 1_000_00, date: '2026-12-08' });

    const o = (await cardOverview(db, card, '2026-12-11'))!;
    expect(o.debt).toBe(14_500_00);
    expect(o.available).toBe(15_500_00);
    // Al corte: 15,000 de deuda; de la tele faltan 9 de 12 mensualidades (9,000). Sin intereses: 6,000; ya abonaste 1,000.
    expect(o.statement).toEqual({ cut: '2026-12-05', nextCut: '2027-01-05', dueDate: '2026-12-25', noInterest: 6_000_00, remaining: 5_000_00, msiPending: 9_000_00 });
    expect(o.msi).toEqual([
      expect.objectContaining({ transactionId: tv, months: 12, paidInstallments: 3, pending: 9_000_00, monthly: 1_000_00 }),
    ]);
  });

  it('la deuda con la que se da de alta después del corte se paga en el siguiente corte', async () => {
    // Caso real: alta el 11 de diciembre, corte el 5. Lo que debe hoy todavía no está en un estado de cuenta.
    const nueva = await addAccount(db, { name: 'Oro', type: 'credit', openingBalance: -8_000_00, statementDay: 5, paymentDay: 25 }, new Date('2026-12-11T16:00:00Z'));
    const hoy = (await cardOverview(db, nueva, '2026-12-11'))!;
    expect(hoy.debt).toBe(8_000_00);
    expect(hoy.statement).toMatchObject({ cut: '2026-12-05', noInterest: 0, remaining: 0 });
    // Después del corte de enero ya entra en el estado de cuenta.
    const enero = (await cardOverview(db, nueva, '2027-01-06'))!;
    expect(enero.statement).toMatchObject({ cut: '2027-01-05', dueDate: '2027-01-25', noInterest: 8_000_00 });
    // Si se dio de alta antes del corte, sí cuenta en ese corte.
    const vieja = await addAccount(db, { name: 'Plata', type: 'credit', openingBalance: -2_000_00, statementDay: 5, paymentDay: 25 }, new Date('2026-12-01T16:00:00Z'));
    expect((await cardOverview(db, vieja, '2026-12-11'))!.statement).toMatchObject({ noInterest: 2_000_00 });
  });

  it('sin fechas de la tarjeta muestra deuda pero no pago sin intereses', async () => {
    const plain = await addAccount(db, { name: 'Otra', type: 'credit', openingBalance: -2_000_00 });
    const o = (await cardOverview(db, plain, '2026-12-11'))!;
    expect(o).toMatchObject({ debt: 2_000_00, available: null, statement: null });
    expect(await cardOverview(db, bank, '2026-12-11')).toBeUndefined();
  });

  it('borrar y deshacer una compra a meses conserva los meses; entra al respaldo', async () => {
    const tv = await spend(6_000_00, '2026-12-01');
    await setMsi(db, tv, 6);
    const rows = await removeTransaction(db, tv);
    expect((await cardOverview(db, card, '2026-12-11'))!.msi).toHaveLength(0);
    await restoreTransaction(db, rows);
    expect((await cardOverview(db, card, '2026-12-11'))!.msi).toHaveLength(1);

    const b = await exportData(db);
    expect(b.tables.msi_purchases).toHaveLength(1);
    await restoreData(db, b);
    expect((await cardOverview(db, card, '2026-12-11'))!.msi[0]).toMatchObject({ months: 6, paidInstallments: 1 });
    expect((await listAccounts(db)).length).toBe(3);
  });
});
