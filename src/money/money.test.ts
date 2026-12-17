import { describe, expect, it } from 'vitest';
import { formatMoney, parseAmount } from './money';

describe('parseAmount', () => {
  it.each([
    ['85', 8500],
    ['85.5', 8550],
    ['85.50', 8550],
    ['$1,234.56', 123456],
    [' 0.01 ', 1],
  ])('convierte %s a %i centavos', (input, cents) => {
    expect(parseAmount(input)).toBe(cents);
  });

  it.each(['', 'abc', '1.234', '-5', '1..2'])('rechaza %s', (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe('formatMoney', () => {
  it('formatea pesos mexicanos', () => {
    expect(formatMoney(123456)).toBe('$1,234.56');
  });

  it('solo muestra centavos cuando los hay', () => {
    expect(formatMoney(15000)).toBe('$150');
    expect(formatMoney(796450)).toBe('$7,964.50');
    expect(formatMoney(5)).toBe('$0.05');
    expect(formatMoney(0)).toBe('$0');
    expect(formatMoney(-50000)).toBe('-$500');
  });
});
