import { describe, expect, it } from 'vitest';
import { annualWorksheet, worksheetRows } from './worksheet';
import { estimateAnnual } from './calc';
import { taxYear } from './tables';

const t = taxYear(2026)!;
const salary = { taxable: 400_000_00, exempt: 20_000_00, withheld: 60_000_00 };
const ded = [
  { kind: 'medical' as const, amount: 5_000_00, date: '2026-03-02', description: 'Dentista' },
  { kind: 'medical' as const, amount: 1_000_00, date: '2026-02-01', description: 'Consulta', paidCash: true },
  { kind: 'retirement' as const, amount: 10_000_00, date: '2026-12-01', description: 'PPR' },
  { kind: 'tuition' as const, amount: 30_000_00, date: '2026-09-01', description: 'Colegio', student: 'Ana', level: 'primaria' as const },
];

describe('hoja de la declaración anual', () => {
  it('usa los mismos números que el cálculo', () => {
    const w = annualWorksheet(2026, salary, ded, t);
    const r = estimateAnnual(salary, ded, t);
    expect(w.calc).toEqual({ taxable: 400_000_00, deductions: r.totalDeductions, base: r.base, tax: r.tax, withheld: 60_000_00, balance: r.balance });
    expect(w.income.total).toBe(420_000_00);
  });

  it('agrupa por tipo en el orden del portal, con lo que no cuenta marcado', () => {
    const w = annualWorksheet(2026, salary, ded, t);
    expect(w.groups.map((g) => [g.kind, g.claimed])).toEqual([
      ['medical', 5_000_00],
      ['retirement', 10_000_00],
      ['tuition', 30_000_00],
    ]);
    expect(w.groups[0]!.items.map((i) => [i.description, i.counts])).toEqual([
      ['Consulta', false],
      ['Dentista', true],
    ]);
  });

  it('muestra los topes y avisa si se pasan o si falta algo', () => {
    const w = annualWorksheet(2026, salary, ded, t);
    expect(w.limits.find((l) => l.label.startsWith('Colegiaturas de Ana'))).toEqual({
      label: 'Colegiaturas de Ana (primaria)',
      claimed: 30_000_00,
      cap: 12_900_00,
    });
    expect(w.warnings.join()).toMatch(/efectivo/);
    expect(w.warnings.join()).toMatch(/Colegiaturas de Ana.*tope/);
    expect(annualWorksheet(2026, { taxable: 0, exempt: 0, withheld: 0 }, [], t).warnings[0]).toMatch(/constancia/);
    expect(w.checklist.at(-1)).toBe('Preséntala a más tardar el 30 de abril de 2027.');
  });

  it('se puede llevar a hoja de cálculo', () => {
    const rows = worksheetRows(annualWorksheet(2026, salary, ded, t));
    expect(rows[0]).toEqual(['Sección', 'Concepto', 'Importe', 'Nota']);
    expect(rows).toContainEqual(['Sueldos', 'ISR retenido', '60000.00', '']);
    expect(rows).toContainEqual(['Honorarios médicos, dentales y gastos hospitalarios', '2026-02-01 Consulta', '1000.00', 'No deducible (efectivo)']);
  });
});
