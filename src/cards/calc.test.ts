import { describe, expect, it } from 'vitest';
import { cardStatement, cutsBetween, dueDateFor, installment, lastCutDate, msiBilled, nextCutDate } from './calc';

describe('fechas de tarjeta', () => {
  it('último y siguiente corte', () => {
    expect(lastCutDate('2026-12-11', 5)).toBe('2026-12-05');
    expect(lastCutDate('2026-12-05', 5)).toBe('2026-12-05');
    expect(lastCutDate('2026-12-04', 5)).toBe('2026-11-05');
    expect(nextCutDate('2026-12-05', 5)).toBe('2027-01-05');
    expect(lastCutDate('2027-02-28', 31)).toBe('2027-02-28');
    expect(lastCutDate('2027-02-27', 31)).toBe('2027-01-31');
  });

  it('fecha límite: el día de pago que sigue al corte', () => {
    expect(dueDateFor('2026-12-05', 25)).toBe('2026-12-25');
    expect(dueDateFor('2026-12-20', 10)).toBe('2027-01-10');
    expect(dueDateFor('2026-12-20', 20)).toBe('2027-01-20');
  });

  it('cortes entre dos fechas', () => {
    expect(cutsBetween('2026-09-10', '2026-12-05', 5)).toBe(3); // oct, nov, dic
    expect(cutsBetween('2026-12-05', '2026-12-05', 5)).toBe(0); // compra el día de corte entra al siguiente
    expect(cutsBetween('2026-12-06', '2027-01-05', 5)).toBe(1);
  });
});

describe('meses sin intereses', () => {
  it('mensualidades que suman exacto', () => {
    expect([1, 2, 3].map((i) => installment(100_00, 3, i))).toEqual([33_33, 33_33, 33_34]);
  });

  it('lo cobrado según los cortes', () => {
    const p = { date: '2026-09-10', amount: 12_000_00, months: 12 };
    expect(msiBilled(p, '2026-12-05', 5)).toEqual({ paidInstallments: 3, billed: 3_000_00 });
    expect(msiBilled(p, '2028-01-05', 5).paidInstallments).toBe(12);
  });
});

describe('pago para no generar intereses', () => {
  it('resta lo que falta de meses y lo ya pagado', () => {
    // Deuda al corte 15,000 de los cuales 12,000 fueron a 12 MSI con 3 mensualidades cobradas (faltan 9,000).
    const s = cardStatement('2026-12-11', {
      statementDay: 5,
      paymentDay: 25,
      debtAtCut: 15_000_00,
      paidSinceCut: 1_000_00,
      msi: [
        { date: '2026-09-10', amount: 12_000_00, months: 12 },
        { date: '2026-12-08', amount: 6_000_00, months: 6 }, // después del corte: no cuenta aún
      ],
    });
    expect(s).toEqual({ cut: '2026-12-05', nextCut: '2027-01-05', dueDate: '2026-12-25', noInterest: 6_000_00, remaining: 5_000_00, msiPending: 9_000_00 });
  });

  it('si ya pagaste todo, no queda nada', () => {
    const s = cardStatement('2026-12-11', { statementDay: 5, paymentDay: 25, debtAtCut: 500_00, paidSinceCut: 800_00, msi: [] });
    expect(s.remaining).toBe(0);
  });
});

import { cardReminders } from './reminders';
describe('avisos de tarjeta', () => {
  it('3 días antes y el día límite, solo si falta pagar', () => {
    const r = cardReminders([
      { id: 'a', name: 'Banorte', dueDate: '2026-12-25', remaining: 5_000_00 },
      { id: 'b', name: 'BBVA', dueDate: '2026-12-25', remaining: 0 },
    ], '2026-12-11');
    expect(r.map((x) => [x.date, x.title])).toEqual([
      ['2026-12-22', 'Paga tu tarjeta Banorte'],
      ['2026-12-25', 'Hoy es la fecha límite de tu tarjeta Banorte'],
    ]);
    expect(r[0]!.body).toContain('$5,000');
    expect(cardReminders([{ id: 'a', name: 'X', dueDate: '2026-12-12', remaining: 1 }], '2026-12-11').map((x) => x.date)).toEqual(['2026-12-12']);
  });

  it('con los datos ocultos no dicen cuánto', () => {
    const r = cardReminders([{ id: 'a', name: 'Banorte', dueDate: '2026-12-25', remaining: 5_000_00 }], '2026-12-11', true);
    expect(r.map((x) => x.body)).toEqual([
      'Para no pagar intereses, paga antes del 25 de diciembre. Ve cuánto en Centavo.',
      'Paga hoy para no pagar intereses. Ve cuánto en Centavo.',
    ]);
  });
});
