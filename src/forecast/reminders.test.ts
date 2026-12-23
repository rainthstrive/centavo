import { describe, expect, it } from 'vitest';
import { shortfallReminders } from './reminders';

const about = (c: number) => `$${c / 100}`;

describe('aviso de saldo que no alcanza', () => {
  it('2 días antes, o hoy si ya es muy pronto', () => {
    const s = { date: '2026-12-20', names: ['Renta'], missing: 500_00 };
    const [r] = shortfallReminders(s, '2026-12-11', about);
    expect(r).toMatchObject({
      date: '2026-12-18',
      title: 'Ojo: tu dinero no alcanza para el 20 de diciembre',
      body: 'Cuando salga Renta te faltarían unos $500 en efectivo y bancos. Revísalo en Centavo.',
    });
    expect(shortfallReminders(s, '2026-12-19', about)[0]!.date).toBe('2026-12-19');
    expect(shortfallReminders(null, '2026-12-11', about)).toEqual([]);
  });

  it('con los datos ocultos no dice cuánto falta', () => {
    const [r] = shortfallReminders({ date: '2026-12-20', names: ['Renta'], missing: 500_00 }, '2026-12-11', null);
    expect(r!.body).toBe('Cuando salga Renta te faltaría dinero en efectivo y bancos. Revísalo en Centavo.');
  });
});
