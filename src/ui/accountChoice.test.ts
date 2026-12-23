/** Pruebas de en qué orden se ofrecen las cuentas y de cómo se eligen los dos lados al pasar dinero. */
import { describe, expect, it } from 'vitest';
import type { Account, AccountType } from '../repos/accounts';
import { byUsage, groupAccounts, iconFor, pickSide, quickAccounts } from './accountChoice';

const account = (id: string, type: AccountType): Account => ({
  id, name: id, type, currency: 'MXN', openingBalance: 0, balance: 0, archived: false,
  statementDay: null, paymentDay: null, creditLimit: null, investmentKind: null, openedOn: '2026-01-01',
});
const all = [
  account('cetes', 'investment'), account('efectivo', 'cash'), account('nu', 'credit'), account('bbva', 'debit'),
  account('auto', 'loan'), account('banorte', 'debit'), account('afore', 'investment'),
];
const ids = (list: Account[]) => list.map((a) => a.id);

describe('orden de las cuentas', () => {
  it('pone primero las más usadas y, sin uso, efectivo y banco', () => {
    const sorted = byUsage(all, new Map([['nu', 9], ['banorte', 3]]));
    expect(ids(sorted)).toEqual(['nu', 'banorte', 'efectivo', 'bbva', 'cetes', 'afore', 'auto']);
  });

  it('con pocas cuentas las ofrece todas; con muchas, cuatro y siempre la elegida', () => {
    const sorted = byUsage(all, new Map());
    expect(quickAccounts(sorted.slice(0, 6), null)).toHaveLength(6);
    expect(ids(quickAccounts(sorted, null))).toEqual(['efectivo', 'bbva', 'banorte', 'nu']);
    expect(ids(quickAccounts(sorted, 'auto'))).toEqual(['efectivo', 'bbva', 'banorte', 'auto']);
    expect(ids(quickAccounts(sorted, null, 'efectivo'))).toEqual(['bbva', 'banorte', 'nu', 'cetes']);
  });

  it('en «Ver todas» están todas, por tipo y sin grupos vacíos', () => {
    expect(groupAccounts(all).map((g) => [g.title, ids(g.accounts)])).toEqual([
      ['Efectivo y banco', ['efectivo', 'bbva', 'banorte']],
      ['Tarjetas de crédito', ['nu']],
      ['Inversiones', ['cetes', 'afore']],
      ['Préstamos', ['auto']],
    ]);
    expect(groupAccounts(all.slice(1, 3))).toHaveLength(2);
  });

  it('una inversión lleva el dibujo de su clase', () => {
    expect(iconFor({ type: 'investment', investmentKind: 'afore' })).toBe('🪙');
    expect(iconFor({ type: 'credit', investmentKind: null })).toBe('💳');
  });
});

describe('pickSide', () => {
  it('elige un lado sin tocar el otro', () => {
    expect(pickSide({ from: 'bbva', to: null }, 'to', 'nu', all)).toEqual({ from: 'bbva', to: 'nu' });
  });

  it('si la cuenta ya estaba del otro lado, las intercambia', () => {
    expect(pickSide({ from: 'bbva', to: 'nu' }, 'from', 'nu', all)).toEqual({ from: 'nu', to: 'bbva' });
    expect(pickSide({ from: null, to: 'nu' }, 'from', 'nu', all)).toEqual({ from: 'nu', to: null });
  });

  it('con solo dos cuentas la otra se elige sola', () => {
    expect(pickSide({ from: null, to: null }, 'from', 'nu', all.slice(2, 4))).toEqual({ from: 'nu', to: 'bbva' });
  });
});
