import { describe, expect, it } from 'vitest';
import { todayAlerts, type TodayInput } from './todayText';

const empty: TodayInput = { bills: [], budgets: [], shortfall: null, backup: { due: false, days: null } };

describe('Para hoy', () => {
  it('sin pendientes no hay avisos', () => {
    expect(todayAlerts(empty)).toEqual([]);
    expect(
      todayAlerts({ ...empty, bills: [{ id: 'a', name: 'Luz', status: 'later', days: 20 }], budgets: [{ name: 'Ropa', level: 'warning' }] }),
    ).toEqual([]);
  });

  it('recibos vencidos y por vencer, con botón para pagar', () => {
    const alerts = todayAlerts({
      ...empty,
      bills: [
        { id: 'a', name: 'Luz (CFE)', status: 'overdue', days: -2 },
        { id: 'b', name: 'Agua', status: 'today', days: 0 },
        { id: 'c', name: 'Gas', status: 'soon', days: 1 },
        { id: 'd', name: 'Internet', status: 'soon', days: 4 },
      ],
    });
    expect(alerts.map((a) => `${a.title} · ${a.detail} · ${a.action} · ${a.to}`)).toEqual([
      'Luz (CFE) · Venció hace 2 días · Pagar · /recibos/a',
      'Agua · Vence hoy · Pagar · /recibos/b',
      'Gas · Vence mañana · Pagar · /recibos/c',
      '1 recibo más · Por vencer o vencidos · Ver · /recibos',
    ]);
  });

  it('pago que no alcanza, límites rebasados y respaldo', () => {
    const alerts = todayAlerts({
      bills: [{ id: 'a', name: 'Luz', status: 'soon', days: 3 }],
      budgets: [
        { name: 'Comida fuera', level: 'over' },
        { name: 'Ropa', level: 'over' },
        { name: 'Súper', level: 'ok' },
      ],
      shortfall: { date: '2026-12-20', names: ['Renta', 'Internet'] },
      backup: { due: true, days: 12 },
    });
    expect(alerts.map((a) => `${a.title} · ${a.detail}`)).toEqual([
      'Luz · Vence en 3 días',
      'Ojo: el 20 de diciembre no te alcanza · Para Renta y Internet',
      'Te pasaste de 2 límites · Comida fuera y Ropa',
      'Haz un respaldo · El último fue hace 12 días',
    ]);
  });

  it('sugerencia de agregar banco o sueldo, que se puede quitar', () => {
    const [a] = todayAlerts({ ...empty, suggestSetup: true });
    expect(a).toMatchObject({ key: 'setup', to: '/cuentas/nueva', action: 'Agregar', dismissible: true });
    expect(todayAlerts({ ...empty, bills: [{ id: 'x', name: 'Luz', status: 'today', days: 0 }] })[0]!.dismissible).toBeUndefined();
  });

  it('un calendario de nómina sin más fechas pide las que siguen', () => {
    const [a] = todayAlerts({ ...empty, outOfDates: [{ id: 'n', name: 'Nómina' }] });
    expect(a).toMatchObject({ title: 'Faltan fechas de Nómina', to: '/fijos/n', action: 'Agregar' });
  });

  it('respaldo que nunca se ha hecho', () => {
    expect(todayAlerts({ ...empty, backup: { due: true, days: null } })[0]!.detail).toBe('Todavía no haces ninguno');
  });

  it('con copia automática pide sacar una del teléfono, y si falló lo dice primero', () => {
    expect(todayAlerts({ ...empty, backup: { due: true, days: 40, auto: 'ok' } })[0]!.title).toBe('Guarda una copia fuera del teléfono');
    const failed = todayAlerts({ ...empty, backup: { due: true, days: 40, auto: 'failed' } });
    expect(failed.map((a) => a.title)).toEqual(['No se guardó tu copia automática']);
  });
});
