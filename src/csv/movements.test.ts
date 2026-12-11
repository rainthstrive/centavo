import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { addAccount, listAccounts } from '../repos/accounts';
import { listCategories } from '../repos/categories';
import { addExpense, addTransfer, listMovements } from '../repos/transactions';
import { parseCsv } from './csv';
import { applyImport, CsvImportError, exportMovementsCsv, parseDate, parseSignedAmount, planImport, undoImport } from './movements';

let db: Db;
let cash: string;
let bank: string;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  cash = (await listAccounts(db))[0]!.id;
  bank = await addAccount(db, { name: 'BBVA', type: 'debit', openingBalance: 0 });
});

describe('fechas e importes', () => {
  it('entiende los formatos comunes en México', () => {
    expect(parseDate('2026-12-01')).toBe('2026-12-01');
    expect(parseDate('01/12/2026')).toBe('2026-12-01');
    expect(parseDate('1-12-26')).toBe('2026-12-01');
    expect(parseDate('05/DIC/2026')).toBe('2026-12-05');
    expect(parseDate('5 diciembre 2026')).toBe('2026-12-05');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('ayer')).toBeNull();
  });

  it('entiende importes con signo, pesos, comas y paréntesis', () => {
    expect(parseSignedAmount('$1,234.50')).toBe(123450);
    expect(parseSignedAmount('-45')).toBe(-4500);
    expect(parseSignedAmount('(300.00)')).toBe(-30000);
    expect(parseSignedAmount('12.5 MXN')).toBe(1250);
    expect(parseSignedAmount('')).toBeNull();
    expect(parseSignedAmount('doce')).toBeNaN();
  });
});

describe('exportar', () => {
  it('escribe todos los movimientos con signo, categoría, cuenta y tipo', async () => {
    const food = (await listCategories(db, 'expense')).find((c) => c.name === 'Comida fuera')!.id;
    await addExpense(db, { accountId: cash, categoryId: food, amount: 120_50, date: '2026-12-02', note: 'Tacos, "El Güero"', tag: 'Viaje' });
    await addTransfer(db, { fromAccountId: bank, toAccountId: cash, amount: 500_00, date: '2026-12-03' });
    const { text, count } = await exportMovementsCsv(db);
    expect(count).toBe(3);
    expect(parseCsv(text)).toEqual([
      ['Fecha', 'Tipo', 'Importe', 'Categoría', 'Cuenta', 'Descripción', 'Etiqueta'],
      ['2026-12-02', 'Gasto', '-120.5', 'Comida fuera', 'Efectivo', 'Tacos, "El Güero"', 'Viaje'],
      ['2026-12-03', 'Transferencia', '-500', '', 'BBVA', '', ''],
      ['2026-12-03', 'Transferencia', '500', '', 'Efectivo', '', ''],
    ]);
  });
});

describe('importar', () => {
  const bankCsv = [
    'Fecha;Concepto;Cargo;Abono;Saldo',
    '01/12/2026;OXXO CENTRO;45.50;;1000',
    '02/12/2026;NOMINA EMPRESA;;9,000.00;10000',
    '02/12/2026;OXXO CENTRO;45.50;;9954.50',
    'XX;renglón roto;1;;',
    '03/12/2026;SIN IMPORTE;;;',
  ].join('\n');

  it('lee un estado de cuenta con cargo y abono y dice qué no entendió', async () => {
    const plan = await planImport(db, bankCsv, bank);
    expect(plan.rows.map((r) => [r.date, r.amount, r.categoryName, r.description, r.accountId === bank])).toEqual([
      ['2026-12-01', -45_50, 'Otros gastos', 'OXXO CENTRO', true],
      ['2026-12-02', 9_000_00, 'Otros ingresos', 'NOMINA EMPRESA', true],
      ['2026-12-02', -45_50, 'Otros gastos', 'OXXO CENTRO', true],
    ]);
    expect(plan.problems).toEqual([
      { line: 5, reason: 'fecha no válida' },
      { line: 6, reason: 'sin importe' },
    ]);
  });

  it('no repite lo que ya estaba y se puede deshacer', async () => {
    const first = await planImport(db, bankCsv, bank);
    const ids = await applyImport(db, first.rows);
    const again = await planImport(db, bankCsv, bank);
    expect(again.rows).toEqual([]);
    expect(again.duplicates).toBe(3);
    expect((await listMovements(db, '2026-12')).length).toBe(3);
    await undoImport(db, ids);
    expect((await listMovements(db, '2026-12')).length).toBe(0);
  });

  it('lo exportado por Centavo regresa con su categoría y cuenta; las transferencias no', async () => {
    const food = (await listCategories(db, 'expense')).find((c) => c.name === 'Comida fuera')!.id;
    await addExpense(db, { accountId: cash, categoryId: food, amount: 120_50, date: '2026-12-02', payee: 'Tacos', tag: 'Viaje' });
    await addTransfer(db, { fromAccountId: bank, toAccountId: cash, amount: 500_00, date: '2026-12-03' });
    const { text } = await exportMovementsCsv(db);
    const fresh = openMemoryDb();
    await migrate(fresh);
    await seedIfEmpty(fresh);
    const freshCash = (await listAccounts(fresh))[0]!.id;
    const other = await addAccount(fresh, { name: 'BBVA', type: 'debit', openingBalance: 0 });
    const plan = await planImport(fresh, text, other);
    expect(plan.transfers).toBe(2);
    expect(plan.rows).toMatchObject([{ amount: -120_50, categoryName: 'Comida fuera', accountId: freshCash, description: 'Tacos', tag: 'Viaje' }]);
  });

  it('avisa si faltan columnas', async () => {
    await expect(planImport(db, 'Concepto,Importe\nx,1', bank)).rejects.toThrow(CsvImportError);
    await expect(planImport(db, 'Fecha,Concepto\n2026-12-01,x', bank)).rejects.toThrow(/importe/);
    await expect(planImport(db, 'Fecha,Importe', bank)).rejects.toThrow(/no tiene movimientos/);
  });
});
