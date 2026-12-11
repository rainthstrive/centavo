import { describe, expect, it } from 'vitest';
import { estimatedDate, homeTarget, monthsUntil, mortgagePayment, planGoal } from './calc';
describe('monthsUntil', () => {
    it('cuenta meses completos', () => {
        expect(monthsUntil('2026-12-11', '2027-12-11')).toBe(12);
        expect(monthsUntil('2026-12-11', '2027-12-10')).toBe(11);
        expect(monthsUntil('2026-12-11', '2026-12-01')).toBe(0);
    });
});
describe('planGoal', () => {
    it('reparte lo que falta entre los meses que quedan', () => {
        const p = planGoal(100_000_00, 400_000_00, '2026-12-11', '2028-12-11');
        expect(p).toMatchObject({ remaining: 300_000_00, monthsLeft: 24, perMonth: 12_500_00, perFortnight: 6_250_00, reached: false, late: false });
        expect(p.ratio).toBeCloseTo(0.25);
    });
    it('meta cumplida no pide más ahorro', () => {
        expect(planGoal(500_00, 400_00, '2026-12-11', '2027-01-01')).toMatchObject({ reached: true, remaining: 0, ratio: 1, perMonth: null });
    });
    it('fecha pasada sin llegar se marca como atrasada', () => {
        expect(planGoal(100_00, 400_00, '2027-02-01', '2027-01-01')).toMatchObject({ late: true, perMonth: null });
    });
    it('menos de un mes: todo lo que falta este mes', () => {
        expect(planGoal(0, 1_000_00, '2026-12-11', '2026-12-30').perMonth).toBe(1_000_00);
    });
    it('sin fecha solo muestra el avance', () => {
        expect(planGoal(0, 1_000_00, '2026-12-11', null)).toMatchObject({ perMonth: null, monthsLeft: null });
    });
});
describe('estimatedDate', () => {
    it('proyecta al ritmo actual', () => {
        expect(estimatedDate('2026-12-11', 30_000_00, 10_000_00)).toBe('2027-03-01');
        expect(estimatedDate('2026-12-11', 30_000_00, 0)).toBeNull();
    });
});
describe('mortgagePayment', () => {
    it('coincide con la fórmula de amortización', () => {
        // 1,000,000 a 10 % anual, 20 años ≈ 9,650.22 al mes
        expect(mortgagePayment(1_000_000_00, 10, 20)).toBe(965_022);
    });
    it('tasa 0 reparte en partes iguales', () => {
        expect(mortgagePayment(120_000_00, 0, 10)).toBe(1_000_00);
    });
});
describe('homeTarget', () => {
    it('suma enganche y gastos y calcula el crédito', () => {
        expect(homeTarget({ price: 2_000_000_00, downPaymentPct: 10, closingCostsPct: 6 })).toEqual({
            downPayment: 200_000_00,
            closingCosts: 120_000_00,
            target: 320_000_00,
            loan: 1_800_000_00,
        });
    });
});
