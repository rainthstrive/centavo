import { describe, expect, it } from 'vitest';
import { historyMonths, previousMonths, remainingInCategory, spread, typicalMonth } from './calc';

describe('cálculos de predicción', () => {
  it('lo que sueles gastar pesa más los meses recientes y no se deja inflar por un mes raro', () => {
    expect(typicalMonth([])).toBe(0);
    expect(typicalMonth([1000, 1000, 1000])).toBe(1000);
    // pesos 1, 2, 3: (1000 + 2·1000 + 3·2000) / 6 = 1500
    expect(typicalMonth([1000, 1000, 2000])).toBe(1500);
    // un mes de 10,000 cuenta como el doble de la mediana (2,000)
    expect(typicalMonth([1000, 10_000, 1000])).toBe(Math.round((1000 + 2 * 2000 + 3 * 1000) / 6));
  });

  it('variación entre meses', () => {
    expect(spread([500])).toBe(0);
    expect(spread([1000, 1000])).toBe(0);
    expect(spread([1000, 3000])).toBe(1414);
  });

  it('meses de historia completos, máximo 6', () => {
    expect(previousMonths('2027-02', 3)).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(historyMonths('2026-12', null)).toEqual([]);
    expect(historyMonths('2026-12', '2026-09-03')).toEqual(['2026-09', '2026-10', '2026-11']);
    // empezó el 20 de septiembre: ese mes quedó a medias
    expect(historyMonths('2026-12', '2026-09-20')).toEqual(['2026-10', '2026-11']);
    expect(historyMonths('2026-12', '2025-01-01')).toHaveLength(6);
    expect(historyMonths('2026-12', '2026-12-01')).toEqual([]);
  });

  it('lo que falta en una categoría', () => {
    expect(remainingInCategory(4000, 1000, 0)).toBe(3000);
    expect(remainingInCategory(4000, 5000, 0)).toBe(0);
    expect(remainingInCategory(8000, 0, 8000)).toBe(8000);
    expect(remainingInCategory(0, 0, 8000)).toBe(8000);
  });
});
