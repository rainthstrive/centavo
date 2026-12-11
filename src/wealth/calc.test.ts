import { describe, expect, it } from 'vitest';
import { annualReturn } from './calc';

describe('rendimiento al año', () => {
  it('un solo aporte que creció 10 % en un año rinde 10 % al año', () => {
    expect(annualReturn([{ date: '2025-12-11', amount: 10_000_00 }], 11_000_00, '2026-12-11')).toBe(1000);
  });

  it('en medio año, 5 % equivale a un poco más de 10 % al año', () => {
    const bp = annualReturn([{ date: '2026-06-11', amount: 10_000_00 }], 10_500_00, '2026-12-11')!;
    expect(bp).toBeGreaterThan(1000);
    expect(bp).toBeLessThan(1030);
  });

  it('toma en cuenta cuándo entró cada peso', () => {
    // 10,000 hace un año y 10,000 hace medio año; al 10 % anual hoy valdrían 11,000 + ~10,488.
    const flows = [
      { date: '2025-12-11', amount: 10_000_00 },
      { date: '2026-06-11', amount: 10_000_00 },
    ];
    const bp = annualReturn(flows, 21_488_00, '2026-12-11')!;
    expect(Math.abs(bp - 1000)).toBeLessThanOrEqual(2);
  });

  it('retiros y pérdidas', () => {
    const flows = [
      { date: '2025-12-11', amount: 10_000_00 },
      { date: '2026-06-11', amount: -2_000_00 },
    ];
    expect(annualReturn(flows, 7_000_00, '2026-12-11')!).toBeLessThan(-500);
  });

  it('no calcula con menos de 90 días ni sin aportes', () => {
    expect(annualReturn([{ date: '2026-11-01', amount: 10_000_00 }], 10_100_00, '2026-12-11')).toBeNull();
    expect(annualReturn([], 0, '2026-12-11')).toBeNull();
    expect(annualReturn([{ date: '2025-01-01', amount: -500_00 }], 0, '2026-12-11')).toBeNull();
  });
});
