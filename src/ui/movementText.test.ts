import { describe, expect, it } from 'vitest';
import type { Movement } from '../repos/transactions';
import {
  dayLabel,
  filterMovements,
  groupByDay,
  listTotalText,
  movementAmount,
  movementKind,
  movementSubtitle,
  movementTitle,
  oneLinePerTransfer,
} from './movementText';

/** Un movimiento de prueba con lo mínimo; lo demás se cambia con `over`. */
function mv(over: Partial<Movement>): Movement {
  return {
    id: Math.random().toString(36),
    date: '2026-12-12',
    amount: -100_00,
    categoryId: 'food',
    categoryName: 'Comida',
    icon: '🍔',
    accountId: 'cash',
    accountName: 'Efectivo',
    note: null,
    payee: null,
    tag: null,
    fromBill: false,
    transferId: null,
    transferAccount: null,
    transferAccountId: null,
    splitParts: null,
    ...over,
  };
}

describe('movimientos', () => {
  it('tipo de movimiento', () => {
    expect(movementKind(mv({}))).toBe('expense');
    expect(movementKind(mv({ amount: 500_00, categoryId: null }))).toBe('income');
    expect(movementKind(mv({ amount: -50_00, transferId: 'x' }))).toBe('transfer');
  });

  it('una sola línea por transferencia', () => {
    const out = mv({ amount: -50_00, transferId: 'x', accountName: 'Efectivo', transferAccount: 'BBVA' });
    const into = mv({ amount: 50_00, transferId: 'x', accountName: 'BBVA', transferAccount: 'Efectivo' });
    const lonely = mv({ amount: 70_00, transferId: 'y', accountName: 'BBVA', transferAccount: 'Nu' });
    expect(oneLinePerTransfer([into, out, lonely])).toEqual([out, lonely]);
    expect(movementTitle(out)).toBe('De Efectivo a BBVA');
    expect(movementTitle(lonely)).toBe('De Nu a BBVA');
    expect(movementAmount(out)).toBe('$50');
  });

  it('filtra por tipo, categoría y búsqueda sin acentos', () => {
    const tacos = mv({ payee: 'Tacos El Güero' });
    const cafe = mv({ payee: 'Café Punta', categoryId: 'fun', categoryName: 'Gustos', note: 'con Ana' });
    const pay = mv({ amount: 9_000_00, categoryId: null, categoryName: null, note: 'Quincena' });
    const all = [tacos, cafe, pay];
    expect(filterMovements(all, 'expense', null, '')).toEqual([tacos, cafe]);
    expect(filterMovements(all, 'income', null, '')).toEqual([pay]);
    expect(filterMovements(all, 'all', 'fun', '')).toEqual([cafe]);
    expect(filterMovements(all, 'all', null, 'cafe')).toEqual([cafe]);
    expect(filterMovements(all, 'all', null, 'GUERO comida')).toEqual([tacos]);
    expect(filterMovements(all, 'all', null, 'ana')).toEqual([cafe]);
  });

  it('filtra por cuenta, contando las dos puntas de una transferencia', () => {
    const cash = mv({ payee: 'Oxxo' });
    const card = mv({ payee: 'Liverpool', accountId: 'bbva', accountName: 'BBVA' });
    const move = mv({ amount: -500_00, transferId: 'x', accountId: 'cash', transferAccountId: 'bbva', transferAccount: 'BBVA' });
    expect(filterMovements([cash, card, move], 'all', null, '', 'bbva')).toEqual([card, move]);
    expect(filterMovements([cash, card, move], 'expense', null, '', 'cash')).toEqual([cash]);
  });

  it('títulos de los días', () => {
    expect(dayLabel('2026-12-12', '2026-12-12')).toBe('Hoy');
    expect(dayLabel('2026-12-11', '2026-12-12')).toBe('Ayer');
    expect(dayLabel('2026-11-30', '2026-12-01')).toBe('Ayer');
    expect(dayLabel('2026-12-10', '2026-12-12')).toBe('Jueves 10 de diciembre');
    expect(dayLabel('2025-12-10', '2026-12-12')).toBe('Miércoles 10 de diciembre de 2025');
  });

  it('agrupa por día y suma solo lo gastado', () => {
    const days = groupByDay(
      [
        mv({ date: '2026-12-12', amount: -120_00 }),
        mv({ date: '2026-12-12', amount: 500_00 }),
        mv({ date: '2026-12-12', amount: -40_00, transferId: 'x' }),
        mv({ date: '2026-12-09', amount: -30_00 }),
      ],
      '2026-12-12',
    );
    expect(days.map((d) => [d.label, d.spent, d.moves.length])).toEqual([
      ['Hoy', 120_00, 3],
      ['Miércoles 9 de diciembre', 30_00, 1],
    ]);
  });

  it('textos de cada línea', () => {
    expect(movementTitle(mv({ payee: 'Oxxo' }))).toBe('Oxxo');
    expect(movementSubtitle(mv({ payee: 'Oxxo' }))).toBe('Comida · Efectivo');
    expect(movementTitle(mv({}))).toBe('Comida');
    expect(movementSubtitle(mv({}))).toBe('Efectivo');
    expect(movementTitle(mv({ categoryName: null }))).toBe('Gasto sin categoría');
    expect(movementAmount(mv({}))).toBe('− $100');
    expect(movementAmount(mv({ amount: 25_00 }))).toBe('+ $25');
  });

  it('total de lo que se ve', () => {
    const list = [mv({ amount: -100_00 }), mv({ amount: -50_00 }), mv({ amount: 1_000_00 })];
    expect(listTotalText(list, 'all')).toBe('3 movimientos · gastaste $150 · te llegó $1,000');
    expect(listTotalText(list.slice(0, 1), 'expense')).toBe('1 gasto: $100');
    expect(listTotalText([], 'all')).toBe('');
  });
});
