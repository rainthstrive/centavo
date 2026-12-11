import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { listAccounts } from './accounts';
import { listCategories } from './categories';
import { listDeductions, deleteDeduction } from './taxes';
import { listMovements, removeTransaction } from './transactions';
import { importInvoice, invoiceImportedOn, removeInvoice } from './invoices';
import { parseInvoice } from '../cfdi/parse';
import { fakeInvoice } from '../cfdi/testInvoice';
import { exportData, restoreData } from '../backup/backup';

let db: Db;
let account: string;
let health: string;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  account = (await listAccounts(db))[0]!.id;
  health = (await listCategories(db, 'expense')).find((c) => c.name === 'Salud y farmacia')!.id;
});

describe('importar facturas', () => {
  it('la anota como gasto y como deducción, con el comercio y el concepto', async () => {
    const inv = parseInvoice(fakeInvoice());
    await importInvoice(db, inv, { expense: { accountId: account, categoryId: health }, deduction: { kind: 'medical' } });
    const [m] = await listMovements(db, '2026-11');
    expect(m).toMatchObject({ amount: -1160_00, payee: 'CONSULTORIO EJEMPLO', date: '2026-11-20' });
    const [d] = await listDeductions(db, 2026);
    expect(d).toMatchObject({ kind: 'medical', amount: 1160_00, paidCash: false });
    expect(d!.description).toMatch(/CONSULTORIO EJEMPLO/);
  });

  it('no anota dos veces la misma factura', async () => {
    const inv = parseInvoice(fakeInvoice());
    await importInvoice(db, inv, { deduction: { kind: 'medical' } });
    expect(await invoiceImportedOn(db, inv.uuid)).not.toBeNull();
    await expect(importInvoice(db, inv, { deduction: { kind: 'medical' } })).rejects.toThrow('ya la habías anotado');
  });

  it('pagada en efectivo, la deducción médica queda marcada y no cuenta', async () => {
    await importInvoice(db, parseInvoice(fakeInvoice({ form: '01' })), { deduction: { kind: 'medical' } });
    expect((await listDeductions(db, 2026))[0]!.paidCash).toBe(true);
  });

  it('deshacer borra el gasto, la deducción y la factura', async () => {
    const inv = parseInvoice(fakeInvoice());
    await importInvoice(db, inv, { expense: { accountId: account, categoryId: health }, deduction: { kind: 'medical' } });
    await removeInvoice(db, inv.uuid);
    expect(await listMovements(db, '2026-11')).toEqual([]);
    expect(await listDeductions(db, 2026)).toEqual([]);
    expect(await invoiceImportedOn(db, inv.uuid)).toBeNull();
  });

  it('si borraste lo que se anotó, se puede volver a traer', async () => {
    const inv = parseInvoice(fakeInvoice());
    await importInvoice(db, inv, { expense: { accountId: account, categoryId: health }, deduction: { kind: 'medical' } });
    await removeTransaction(db, (await listMovements(db, '2026-11'))[0]!.id);
    expect(await invoiceImportedOn(db, inv.uuid)).not.toBeNull(); // aún queda la deducción
    await deleteDeduction(db, (await listDeductions(db, 2026))[0]!.id);
    expect(await invoiceImportedOn(db, inv.uuid)).toBeNull();
    await importInvoice(db, inv, { deduction: { kind: 'medical' } });
    expect(await listDeductions(db, 2026)).toHaveLength(1);
  });

  it('pide hacer algo y viaja en el respaldo', async () => {
    const inv = parseInvoice(fakeInvoice());
    await expect(importInvoice(db, inv, {})).rejects.toThrow('Elige');
    await importInvoice(db, inv, { deduction: { kind: 'medical' } });
    const other = openMemoryDb();
    await migrate(other);
    await restoreData(other, await exportData(db));
    expect(await invoiceImportedOn(other, inv.uuid)).not.toBeNull();
  });
});
