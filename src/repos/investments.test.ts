import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { addAccount, getAccount, listAccounts, ownMoney, updateAccount } from './accounts';
import { addTransfer } from './transactions';
import {
  gainBasisPoints,
  getInvestment,
  investmentTotals,
  listInvestments,
  listValues,
  removeValue,
  restoreValue,
  setValue,
} from './investments';
import { exportData, restoreData } from '../backup/backup';

let db: Db;
let bank: string;
let cetes: string;

const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  bank = await addAccount(db, { name: 'Banco', type: 'debit', openingBalance: 50_000_00 });
  cetes = await addAccount(db, { name: 'Cetesdirecto', type: 'investment', investmentKind: 'cetes', openingBalance: 10_000_00 });
});

describe('inversiones', () => {
  it('sin valor anotado, vale lo mismo que lo aportado', async () => {
    const i = (await getInvestment(db, cetes, '2026-12-11'))!;
    expect(i).toMatchObject({ kind: 'cetes', contributed: 10_000_00, value: 10_000_00, gain: 0, gainBp: 0, valuedOn: null });
  });

  it('con valor anotado calcula la ganancia, y suma lo que entra después', async () => {
    await setValue(db, cetes, '2026-12-01', 10_250_00, at('2026-12-01T10:00:00Z'));
    let i = (await getInvestment(db, cetes, '2026-12-11'))!;
    expect(i).toMatchObject({ contributed: 10_000_00, value: 10_250_00, gain: 250_00, gainBp: 250, valuedOn: '2026-12-01' });

    // Pasas 2,000 más el día 5: lo aportado y el valor suben igual; la ganancia no cambia.
    await addTransfer(db, { fromAccountId: bank, toAccountId: cetes, amount: 2_000_00, date: '2026-12-05' });
    i = (await getInvestment(db, cetes, '2026-12-11'))!;
    expect(i).toMatchObject({ contributed: 12_000_00, value: 12_250_00, gain: 250_00 });

    // Sacas 1,000: bajan los dos.
    await addTransfer(db, { fromAccountId: cetes, toAccountId: bank, amount: 1_000_00, date: '2026-12-08' });
    expect((await getInvestment(db, cetes, '2026-12-11'))!).toMatchObject({ contributed: 11_000_00, value: 11_250_00 });
  });

  it('un movimiento del mismo día cuenta solo si se anotó después del valor', async () => {
    await addTransfer(db, { fromAccountId: bank, toAccountId: cetes, amount: 1_000_00, date: '2026-12-10' }, at('2026-12-10T09:00:00Z'));
    await setValue(db, cetes, '2026-12-10', 11_100_00, at('2026-12-10T10:00:00Z')); // ya incluye los 1,000
    await addTransfer(db, { fromAccountId: bank, toAccountId: cetes, amount: 500_00, date: '2026-12-10' }, at('2026-12-10T11:00:00Z'));
    expect((await getInvestment(db, cetes, '2026-12-11'))!).toMatchObject({ contributed: 11_500_00, value: 11_600_00, gain: 100_00 });
  });

  it('si pierde, la ganancia es negativa', async () => {
    await setValue(db, cetes, '2026-12-01', 9_500_00);
    expect((await getInvestment(db, cetes, '2026-12-11'))!).toMatchObject({ gain: -500_00, gainBp: -500 });
  });

  it('anotar otro valor el mismo día lo reemplaza, y se puede deshacer', async () => {
    await setValue(db, cetes, '2026-11-01', 10_100_00, at('2026-11-01T10:00:00Z'));
    const first = await setValue(db, cetes, '2026-12-01', 10_200_00, at('2026-12-01T10:00:00Z'));
    const second = await setValue(db, cetes, '2026-12-01', 10_300_00, at('2026-12-01T11:00:00Z'));
    expect(second.replaced).toMatchObject({ id: first.id, value: 10_200_00 });
    expect((await listValues(db, cetes)).map((v) => [v.date, v.value])).toEqual([
      ['2026-12-01', 10_300_00],
      ['2026-11-01', 10_100_00],
    ]);

    // Deshacer: se quita el nuevo y regresa el que reemplazó.
    await removeValue(db, second.id);
    await restoreValue(db, second.replaced!);
    expect((await getInvestment(db, cetes, '2026-12-11'))!.value).toBe(10_200_00);

    // Borrar el último deja el anterior.
    const removed = await removeValue(db, first.id);
    expect(removed?.value).toBe(10_200_00);
    expect((await getInvestment(db, cetes, '2026-12-11'))!).toMatchObject({ value: 10_100_00, valuedOn: '2026-11-01' });
  });

  it('no acepta valores negativos ni cuentas que no son inversión', async () => {
    await expect(setValue(db, cetes, '2026-12-01', -1)).rejects.toThrow();
    await expect(setValue(db, bank, '2026-12-01', 100)).rejects.toThrow('No es una inversión');
  });

  it('lista y suma todas las inversiones; no cuentan como dinero para gastar', async () => {
    const ppr = await addAccount(db, { name: 'PPR', type: 'investment', investmentKind: 'ppr', openingBalance: 30_000_00 });
    await setValue(db, cetes, '2026-12-01', 10_500_00);
    await setValue(db, ppr, '2026-12-01', 29_000_00);
    const list = await listInvestments(db, '2026-12-11');
    expect(list.map((i) => [i.account.name, i.kind, i.gain])).toEqual([
      ['Cetesdirecto', 'cetes', 500_00],
      ['PPR', 'ppr', -1_000_00],
    ]);
    expect(investmentTotals(list)).toEqual({ contributed: 40_000_00, value: 39_500_00, gain: -500_00, gainBp: -125 });

    const cash = (await listAccounts(db)).find((a) => a.type === 'cash')!.balance;
    expect(ownMoney(await listAccounts(db))).toBe(cash + 50_000_00);
  });

  it('la clase de inversión solo se guarda en inversiones', async () => {
    expect((await getAccount(db, bank))!.investmentKind).toBeNull();
    await updateAccount(db, cetes, { name: 'Fondo', type: 'investment', openingBalance: 10_000_00 });
    expect((await getAccount(db, cetes))!.investmentKind).toBe('otra');
    await updateAccount(db, cetes, { name: 'Fondo', type: 'debit', openingBalance: 10_000_00, investmentKind: 'fondo' });
    expect((await getAccount(db, cetes))!.investmentKind).toBeNull();
  });

  it('los valores viajan en el respaldo', async () => {
    await setValue(db, cetes, '2026-12-01', 10_400_00);
    const backup = await exportData(db);
    const other = openMemoryDb();
    await migrate(other);
    await restoreData(other, backup);
    expect((await getInvestment(other, cetes, '2026-12-11'))!).toMatchObject({ kind: 'cetes', value: 10_400_00, gain: 400_00 });
  });

  it('puntos base', () => {
    expect(gainBasisPoints(250_00, 10_000_00)).toBe(250);
    expect(gainBasisPoints(1, 3)).toBe(3333);
    expect(gainBasisPoints(100, 0)).toBeNull();
  });
});

describe('rendimiento y valor en una fecha', () => {
  it('rendimiento al año desde la fecha en que dijiste que la tienes', async () => {
    const fondo = await addAccount(db, {
      name: 'Fondo',
      type: 'investment',
      investmentKind: 'fondo',
      openingBalance: 10_000_00,
      openedOn: '2025-12-11',
    });
    expect((await getInvestment(db, fondo, '2026-12-11'))!.annualBp).toBeNull(); // sin valor anotado
    await setValue(db, fondo, '2026-12-11', 11_000_00);
    expect((await getInvestment(db, fondo, '2026-12-11'))!.annualBp).toBe(1000);
  });

  it('si se agregó hace poco, aún es pronto para decir cuánto rinde al año', async () => {
    await setValue(db, cetes, '2026-12-11', 10_100_00);
    const created = (await getAccount(db, cetes))!.openedOn;
    expect((await getInvestment(db, cetes, created))!.annualBp).toBeNull();
  });

  it('valueAsOf mira solo lo que había hasta esa fecha', async () => {
    const { valueAsOf } = await import('./investments');
    const acc = { openingBalance: 10_000_00 };
    const moves = [
      { date: '2026-03-10', amount: 2_000_00, createdAt: '2026-03-10T10:00:00Z' },
      { date: '2026-05-10', amount: -1_000_00, createdAt: '2026-05-10T10:00:00Z' },
    ];
    const values = [
      { id: 'a', accountId: 'x', date: '2026-02-28', value: 10_100_00, createdAt: '2026-02-28T10:00:00Z' },
      { id: 'b', accountId: 'x', date: '2026-04-30', value: 12_300_00, createdAt: '2026-04-30T10:00:00Z' },
    ];
    expect(valueAsOf(acc, moves, values, '2026-01-31')).toMatchObject({ contributed: 10_000_00, value: 10_000_00 });
    expect(valueAsOf(acc, moves, values, '2026-03-31')).toMatchObject({ contributed: 12_000_00, value: 12_100_00 });
    expect(valueAsOf(acc, moves, values, '2026-05-31')).toMatchObject({ contributed: 11_000_00, value: 11_300_00 });
  });
});
