import { describe, expect, it } from 'vitest';
import { dailyPlan } from './daily';

describe('saldo día por día', () => {
  it('reparte el gasto diario y aplica pagos en su fecha', () => {
    const p = dailyPlan(10_000_00, '2026-12-28', '2026-12-31', [
      { date: '2026-12-30', name: 'Renta', amount: -6_000_00 },
      { date: '2026-12-31', name: 'Nómina', amount: 9_000_00 },
    ], 1_000_01);
    expect(p.days.map((d) => d.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']);
    // 1,000.01 entre 4 días: 250.01 el primero y 250.00 los demás
    expect(p.days.map((d) => d.balance)).toEqual([9_749_99, 9_499_99, 3_249_99, 11_999_99]);
    expect(p.lowest).toEqual({ date: '2026-12-30', balance: 3_249_99 });
    expect(p.shortfall).toBeNull();
    expect(p.days.at(-1)!.balance).toBe(10_000_00 - 1_000_01 - 6_000_00 + 9_000_00);
  });

  it('avisa el primer pago que ya no alcanza', () => {
    const p = dailyPlan(5_000_00, '2026-12-11', '2026-12-31', [
      { date: '2026-12-15', name: 'Nómina', amount: 3_000_00 },
      { date: '2026-12-15', name: 'Luz', amount: -500_00 },
      { date: '2026-12-20', name: 'Renta', amount: -8_000_00 },
      { date: '2026-12-25', name: 'Pago de Tarjeta', amount: -1_000_00 },
    ], 0);
    expect(p.shortfall).toEqual({ date: '2026-12-20', names: ['Renta'], missing: 500_00 });
    expect(p.lowest).toEqual({ date: '2026-12-25', balance: -1_500_00 });
  });

  it('el gasto diario solo no cuenta como pago que no alcanza', () => {
    const p = dailyPlan(100_00, '2026-12-30', '2026-12-31', [], 300_00);
    expect(p.shortfall).toBeNull();
    expect(p.lowest.balance).toBe(-200_00);
  });
});
