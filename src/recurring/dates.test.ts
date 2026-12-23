import { describe, expect, it } from 'vitest';
import { dueDates, fillFortnights, followingOccurrence, isDate, nextOccurrence, type Schedule } from './dates';

const monthly = (day: number): Schedule => ({ frequency: 'monthly', day });
const biweekly: Schedule = { frequency: 'biweekly', day: 0 };

describe('fechas de movimientos fijos', () => {
  it('cada mes', () => {
    expect(nextOccurrence('2026-12-11', monthly(1))).toBe('2027-01-01');
    expect(nextOccurrence('2026-12-11', monthly(11))).toBe('2026-12-11');
    expect(followingOccurrence('2027-01-31', monthly(31))).toBe('2027-02-28');
    expect(followingOccurrence('2027-02-28', monthly(31))).toBe('2027-03-31');
  });

  it('cada quincena: 15 y último día', () => {
    expect(nextOccurrence('2026-12-11', biweekly)).toBe('2026-12-15');
    expect(nextOccurrence('2026-12-16', biweekly)).toBe('2026-12-31');
    expect(followingOccurrence('2026-12-31', biweekly)).toBe('2027-01-15');
    expect(followingOccurrence('2027-02-15', biweekly)).toBe('2027-02-28');
  });

  it('todas las que ya tocaron', () => {
    expect(dueDates('2026-11-15', '2026-12-20', biweekly)).toEqual(['2026-11-15', '2026-11-30', '2026-12-15']);
    expect(dueDates('2026-12-21', '2026-12-20', monthly(21))).toEqual([]);
  });

  it('cada 14 días y cada semana, desde una fecha de referencia', () => {
    const s: Schedule = { frequency: 'fortnightly', day: 0, dates: ['2026-01-09'] };
    expect(nextOccurrence('2026-01-01', s)).toBe('2026-01-09'); // no empieza antes
    expect(nextOccurrence('2026-01-09', s)).toBe('2026-01-09');
    expect(nextOccurrence('2026-01-10', s)).toBe('2026-01-23');
    expect(nextOccurrence('2026-12-23', s)).toBe('2026-12-25');
    expect(followingOccurrence('2026-12-25', s)).toBe('2027-01-08');
    // Hay meses con tres pagos.
    expect(dueDates('2026-07-10', '2026-08-07', s)).toEqual(['2026-07-10', '2026-07-24', '2026-08-07']);
    expect(nextOccurrence('2026-01-10', { ...s, frequency: 'weekly' })).toBe('2026-01-16');
  });

  it('calendario de nómina: respeta las fechas movidas y se acaba', () => {
    const s: Schedule = { frequency: 'calendar', day: 0, dates: ['2026-04-01', '2026-03-06', '2026-03-18'] };
    expect(dueDates('2026-03-06', '2026-04-30', s)).toEqual(['2026-03-06', '2026-03-18', '2026-04-01']);
    expect(followingOccurrence('2026-04-01', s)).toBeNull();
    expect(dueDates(null, '2026-04-30', s)).toEqual([]);
  });

  it('llena el año cada 14 días desde la última fecha', () => {
    const y = fillFortnights(['2027-01-08']);
    expect(y).toHaveLength(26);
    expect([y[1], y.at(-1)]).toEqual(['2027-01-22', '2027-12-24']);
    expect(fillFortnights(['2026-12-23']).slice(0, 2)).toEqual(['2026-12-23', '2027-01-06']);
    expect(fillFortnights([])).toEqual([]);
  });

  it('reconoce fechas que no existen', () => {
    expect(isDate('2028-02-29')).toBe(true);
    expect(['2027-02-29', '2027-13-01', '', '9/1/2026'].map(isDate)).toEqual([false, false, false, false]);
  });
});
