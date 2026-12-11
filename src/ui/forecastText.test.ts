import { describe, expect, it } from 'vitest';
import { about, forecastHeadline, forecastReasons } from './forecastText';
import type { MonthForecast } from '../repos/forecast';

const base: MonthForecast = {
  today: '2026-12-11', endDate: '2026-12-31', haveNow: 10_000_00, incoming: 0, fixedOut: 0, cardsOut: 0, dailyOut: 0,
  end: 10_000_00, low: null, high: null, monthsOfData: 0, items: [], billsWithoutAmount: [], categories: [],
};

describe('textos de la predicción', () => {
  it('redondea a cientos o decenas de pesos', () => {
    expect(about(12_345_67)).toBe('$12,300');
    expect(about(456_00)).toBe('$460');
  });

  it('avisa si no alcanza', () => {
    expect(forecastHeadline({ ...base, end: -1_520_00 })).toEqual({ text: 'Si sigues así, a fin de mes te faltarían unos $1,500', tone: 'warn' });
    expect(forecastHeadline(base).tone).toBe('good');
  });

  it('explica que sin historia solo cuenta lo seguro', () => {
    const r = forecastReasons({ ...base, billsWithoutAmount: ['Agua'] });
    expect(r.some((x) => x.includes('no contamos el gasto de todos los días'))).toBe(true);
    expect(r.some((x) => x.startsWith('Agua vence este mes'))).toBe(true);
  });
});
