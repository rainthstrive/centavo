import { describe, expect, it } from 'vitest';
import { checkSplit } from './split';

describe('dividir un gasto', () => {
  it('a la categoría principal le queda el resto', () => {
    const c = checkSplit(1_000_00, 'super', [{ categoryId: 'farmacia', amountText: '200' }, { categoryId: 'ropa', amountText: '100.50' }]);
    expect(c.rest).toBe(699_50);
    expect(c.error).toBeNull();
    expect(c.parts).toEqual([
      { categoryId: 'super', amount: 699_50 },
      { categoryId: 'farmacia', amount: 200_00 },
      { categoryId: 'ropa', amount: 100_50 },
    ]);
  });

  it('dice qué falta en cada renglón y si las partes se pasan', () => {
    const c = checkSplit(300_00, 'super', [{ categoryId: '', amountText: '100' }, { categoryId: 'ropa', amountText: '' }]);
    expect(c.rowErrors).toEqual(['Elige en qué fue', 'Escribe cuánto fue de esto']);
    expect(c.parts).toBeNull();
    const over = checkSplit(300_00, 'super', [{ categoryId: 'ropa', amountText: '300' }]);
    expect(over.error).toBe('Las partes suman $300.00, y el gasto es de $300.00. Deben sumar menos.');
    expect(over.parts).toBeNull();
    expect(checkSplit(300_00, null, [{ categoryId: 'ropa', amountText: '10' }]).parts).toBeNull();
  });
});
