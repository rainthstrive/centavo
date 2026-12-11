import { describe, expect, it } from 'vitest';
import { buildReminders, longDate } from './reminders';
describe('buildReminders', () => {
    const luz = { id: 'a', name: 'Luz (CFE)', nextDue: '2026-12-20', reminderDays: 3 };
    it('crea un aviso días antes y otro el día del vencimiento', () => {
        const r = buildReminders([luz], '2026-12-11');
        expect(r.map((x) => [x.date, x.title])).toEqual([
            ['2026-12-17', 'Tu recibo de Luz (CFE) vence pronto'],
            ['2026-12-20', 'Hoy vence tu recibo de Luz (CFE)'],
        ]);
        expect(r[0].body).toContain('20 de diciembre');
        expect(new Set(r.map((x) => x.id)).size).toBe(2);
    });
    it('no programa avisos en fechas que ya pasaron', () => {
        expect(buildReminders([luz], '2026-12-18').map((x) => x.date)).toEqual(['2026-12-20']);
        expect(buildReminders([luz], '2026-12-21')).toEqual([]);
    });
    it('cruza cambios de mes al restar días', () => {
        const r = buildReminders([{ ...luz, nextDue: '2027-01-02' }], '2026-12-11');
        expect(r[0].date).toBe('2026-12-30');
    });
    it('ids estables para poder reemplazar avisos', () => {
        expect(buildReminders([luz], '2026-12-11')).toEqual(buildReminders([luz], '2026-12-12'));
    });
});
describe('longDate', () => {
    it('escribe la fecha como se dice', () => {
        expect(longDate('2027-02-05')).toBe('5 de febrero');
    });
});
