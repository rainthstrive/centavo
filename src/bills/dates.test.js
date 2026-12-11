import { describe, expect, it } from 'vitest';
import { addMonths, daysBetween, dueStatus, firstDueDate, nextDueDate } from './dates';
describe('addMonths', () => {
    it('suma meses conservando el día', () => {
        expect(addMonths('2026-12-15', 1, 15)).toBe('2027-01-15');
        expect(addMonths('2026-11-10', 2, 10)).toBe('2027-01-10');
    });
    it('usa el último día cuando el mes es corto', () => {
        expect(addMonths('2027-01-31', 1, 31)).toBe('2027-02-28');
        expect(addMonths('2028-01-31', 1, 31)).toBe('2028-02-29');
        // tras un mes corto regresa al día original
        expect(addMonths('2027-02-28', 1, 31)).toBe('2027-03-31');
    });
});
describe('firstDueDate', () => {
    it('es este mes si el día aún no pasa', () => {
        expect(firstDueDate('2026-12-11', 20)).toBe('2026-12-20');
        expect(firstDueDate('2026-12-11', 11)).toBe('2026-12-11');
    });
    it('es el mes siguiente si el día ya pasó', () => {
        expect(firstDueDate('2026-12-11', 5)).toBe('2027-01-05');
    });
});
describe('nextDueDate', () => {
    const luz = { firstDueDate: '2026-12-20', frequencyMonths: 2, dueDay: 20 };
    it('sin pagos es el primer vencimiento', () => {
        expect(nextDueDate(luz, null)).toBe('2026-12-20');
    });
    it('recibo bimestral: dos meses después del último pagado', () => {
        expect(nextDueDate(luz, '2026-12-20')).toBe('2027-02-20');
    });
});
describe('dueStatus', () => {
    it('distingue vencido, hoy, pronto y después', () => {
        expect(dueStatus('2026-12-10', '2026-12-11', 3)).toEqual({ status: 'overdue', days: -1 });
        expect(dueStatus('2026-12-11', '2026-12-11', 3)).toEqual({ status: 'today', days: 0 });
        expect(dueStatus('2026-12-14', '2026-12-11', 3)).toEqual({ status: 'soon', days: 3 });
        expect(dueStatus('2026-12-15', '2026-12-11', 3)).toEqual({ status: 'later', days: 4 });
    });
    it('cuenta días a través de cambios de año', () => {
        expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    });
});
