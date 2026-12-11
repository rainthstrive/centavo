import { describe, expect, it } from 'vitest';
import { dueDates, followingOccurrence, nextOccurrence } from './dates';
describe('fechas de movimientos fijos', () => {
    it('cada mes', () => {
        expect(nextOccurrence('2026-12-11', 'monthly', 1)).toBe('2027-01-01');
        expect(nextOccurrence('2026-12-11', 'monthly', 11)).toBe('2026-12-11');
        expect(followingOccurrence('2027-01-31', 'monthly', 31)).toBe('2027-02-28');
        expect(followingOccurrence('2027-02-28', 'monthly', 31)).toBe('2027-03-31');
    });
    it('cada quincena: 15 y último día', () => {
        expect(nextOccurrence('2026-12-11', 'biweekly', 0)).toBe('2026-12-15');
        expect(nextOccurrence('2026-12-16', 'biweekly', 0)).toBe('2026-12-31');
        expect(followingOccurrence('2026-12-31', 'biweekly', 0)).toBe('2027-01-15');
        expect(followingOccurrence('2027-02-15', 'biweekly', 0)).toBe('2027-02-28');
    });
    it('todas las que ya tocaron', () => {
        expect(dueDates('2026-11-15', '2026-12-20', 'biweekly', 0)).toEqual(['2026-11-15', '2026-11-30', '2026-12-15']);
        expect(dueDates('2026-12-21', '2026-12-20', 'monthly', 21)).toEqual([]);
    });
});
