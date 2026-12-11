import { describe, expect, it } from 'vitest';
import { annualTax, estimateAnnual, pprRoom } from './calc';
import { defaultTaxYear, taxYear } from './tables';
const t = taxYear(2026);
describe('tarifa anual 2026', () => {
    it('calcula con cuota fija más excedente sobre el límite inferior', () => {
        expect(annualTax(0, t)).toBe(0);
        // 10,000: primer renglón, 1.92 % de (10,000 - 0.01)
        expect(annualTax(10_000_00, t)).toBe(Math.round((10_000_00 - 1) * 0.0192));
        // 300,000: 22,282.14 + 21.36 % × (300,000 - 210,403.70) = 41,419.91
        expect(annualTax(300_000_00, t)).toBe(41_419_91);
        // 1,000,000: 125,485.07 + 30 % × (1,000,000 - 668,840.15) = 224,833.03 (redondeado)
        expect(annualTax(1_000_000_00, t)).toBe(224_833_03);
    });
});
describe('declaración anual de asalariado', () => {
    const salary = { taxable: 300_000_00, exempt: 10_000_00, withheld: 41_419_91 };
    it('sin deducciones, sale en ceros', () => {
        const r = estimateAnnual(salary, [], t);
        expect(r.balance).toBe(0);
        expect(r.mustFile).toBe(false);
    });
    it('las deducciones generan saldo a favor', () => {
        const r = estimateAnnual(salary, [{ kind: 'medical', amount: 20_000_00 }], t);
        expect(r.general).toBe(20_000_00);
        expect(r.base).toBe(280_000_00);
        // 20,000 × 21.36 % = 4,272.00
        expect(r.balance).toBe(4_272_00);
    });
    it('aplica el tope global: 15 % del ingreso total (con exentos)', () => {
        const r = estimateAnnual(salary, [{ kind: 'medical', amount: 100_000_00 }], t);
        expect(r.generalCap).toBe(46_500_00); // 15 % de 310,000
        expect(r.general).toBe(46_500_00);
    });
    it('el tope global no pasa de 5 UMA anuales', () => {
        const r = estimateAnnual({ taxable: 2_000_000_00, exempt: 0, withheld: 0 }, [{ kind: 'medical', amount: 500_000_00 }], t);
        expect(r.generalCap).toBe(213_973_20);
    });
    it('médicos en efectivo no cuentan', () => {
        const r = estimateAnnual(salary, [{ kind: 'medical', amount: 5_000_00, paidCash: true }], t);
        expect(r.excludedCash).toBe(5_000_00);
        expect(r.totalDeductions).toBe(0);
    });
    it('PPR va fuera del tope global, hasta 10 % del ingreso gravado', () => {
        const r = estimateAnnual(salary, [
            { kind: 'medical', amount: 100_000_00 },
            { kind: 'retirement', amount: 50_000_00 },
        ], t);
        expect(r.general).toBe(46_500_00);
        expect(r.retirementCap).toBe(30_000_00);
        expect(r.retirement).toBe(30_000_00);
        expect(r.totalDeductions).toBe(76_500_00);
    });
    it('colegiaturas con tope por alumno y nivel, fuera del tope global', () => {
        const r = estimateAnnual(salary, [
            { kind: 'tuition', amount: 10_000_00, student: 'Ana', level: 'primaria' },
            { kind: 'tuition', amount: 10_000_00, student: 'ana ', level: 'primaria' },
            { kind: 'tuition', amount: 5_000_00, student: 'Luis', level: 'preescolar' },
        ], t);
        expect(r.tuition).toBe(12_900_00 + 5_000_00);
        expect(r.tuitionClaimed).toBe(25_000_00);
    });
    it('funerarios hasta 1 UMA anual', () => {
        const r = estimateAnnual(salary, [{ kind: 'funeral', amount: 60_000_00 }], t);
        expect(r.general).toBe(42_794_64);
    });
    it('obligación de declarar: más de 400 mil, dos patrones o dejó de trabajar', () => {
        expect(estimateAnnual({ taxable: 395_000_00, exempt: 10_000_00, withheld: 0 }, [], t).mustFile).toBe(true);
        expect(estimateAnnual({ ...salary, multipleEmployers: true }, [], t).mustFile).toBe(true);
        expect(estimateAnnual({ ...salary, leftJob: true }, [], t).mustFile).toBe(true);
    });
    it('cuánto más puedes poner en tu PPR y cuánto te ahorrarías', () => {
        const r = pprRoom(salary, [{ kind: 'retirement', amount: 10_000_00 }], t);
        expect(r.room).toBe(20_000_00);
        expect(r.saving).toBe(4_272_00);
    });
});
describe('ejercicio por omisión', () => {
    it('hasta abril es el del año pasado', () => {
        expect(defaultTaxYear('2027-04-30')).toBe(2026);
        expect(defaultTaxYear('2027-05-01')).toBe(2027);
        expect(defaultTaxYear('2026-12-11')).toBe(2026);
    });
});
import { taxReminders } from './reminders';
describe('avisos fiscales', () => {
    it('abril para la declaración pendiente y diciembre para el PPR, sin fechas pasadas', () => {
        expect(taxReminders('2026-12-11', new Set()).map((r) => r.date)).toEqual(['2027-04-01', '2027-04-23']);
        expect(taxReminders('2027-04-10', new Set()).map((r) => r.date)).toEqual(['2027-04-23', '2028-04-01', '2028-04-23', '2027-12-01']);
        expect(taxReminders('2027-04-10', new Set([2026])).map((r) => r.date)).toEqual(['2028-04-01', '2028-04-23', '2027-12-01']);
    });
});
