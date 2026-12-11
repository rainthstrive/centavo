import { describe, expect, it } from 'vitest';
import { about, checkLine, forecastHeadline, forecastReasons, goalPace, monthNetText, planText } from './forecastText';
import type { GoalOverview } from '../repos/goals';
import type { MonthForecast } from '../repos/forecast';

const base: MonthForecast = {
  today: '2026-12-11', endDate: '2026-12-31', haveNow: 10_000_00, incoming: 0, fixedOut: 0, cardsOut: 0, dailyOut: 0,
  end: 10_000_00, low: null, high: null, monthsOfData: 0, items: [], billsWithoutAmount: [], categories: [],
  plan: { days: [], lowest: { date: '2026-12-11', balance: 10_000_00 }, shortfall: null },
  monthNet: 0, season: null,
};

describe('textos de la predicción', () => {
  it('redondea a cientos o decenas de pesos', () => {
    expect(about(12_345_67)).toBe('$12,300');
    expect(about(456_00)).toBe('$460');
  });

  it('avisa si no alcanza', () => {
    expect(forecastHeadline({ ...base, end: -1_520_00 })).toEqual({ text: 'Si sigues así, a fin de mes te faltarían unos $1,500', tone: 'warn' });
    expect(forecastHeadline(base).tone).toBe('good');
  });

  it('si un pago no alcanza, Inicio lo dice primero', () => {
    const plan = { ...base.plan, shortfall: { date: '2026-12-20', names: ['Renta'], missing: 512_00 } };
    expect(forecastHeadline({ ...base, plan })).toEqual({ text: 'Ojo: el 20 de diciembre no te alcanza para Renta', tone: 'warn' });
    expect(planText({ ...base, plan })).toEqual({
      text: 'El 20 de diciembre, cuando salga Renta, te faltarían unos $510 en efectivo y bancos. Puedes pasar dinero de otra cuenta, aplazar un gasto o revisar si te llega otro ingreso antes.',
      tone: 'warn',
    });
  });

  it('si todo alcanza, dice cuál es el día más justo', () => {
    const plan = { ...base.plan, lowest: { date: '2026-12-14', balance: 1_234_00 } };
    expect(planText({ ...base, plan }).text).toBe('Te alcanza para todos tus pagos de este mes. El día más justo es el 14 de diciembre, con unos $1,200.');
    const broke = { ...base.plan, lowest: { date: '2026-12-29', balance: -50_00 } };
    expect(planText({ ...base, plan: broke }).text).toBe('Tus pagos fijos alcanzan, pero al ritmo de siempre tu efectivo y bancos se acabarían alrededor del 29 de diciembre.');
  });

  it('explica que sin historia solo cuenta lo seguro', () => {
    const r = forecastReasons({ ...base, billsWithoutAmount: ['Agua'] });
    expect(r.some((x) => x.includes('no contamos el gasto de todos los días'))).toBe(true);
    expect(r.some((x) => x.startsWith('Agua vence este mes'))).toBe(true);
  });

  it('temporadas en el "¿por qué?"', () => {
    const r = forecastReasons({
      ...base,
      monthsOfData: 6,
      season: { month: '2025-12', expenses: [{ name: 'Ropa', lastYear: 3_000_00, typical: 800_00 }], extraIncome: [{ name: 'Aguinaldo', amount: 15_000_00 }] },
    });
    expect(r).toContain('En diciembre de 2025 gastaste $3,000.00 en Ropa, más de lo normal ($800.00), así que este mes esperamos lo mismo.');
    expect(r).toContain('En diciembre de 2025 te llegaron $15,000.00 de Aguinaldo. No lo contamos hasta que llegue; si llega, te quedará más.');
  });

  it('meta y acierto', () => {
    const goal = { name: 'Casa', plan: { remaining: 100_000_00 } } as GoalOverview;
    expect(goalPace(goal, 4_000_00, '2026-12-11')).toBe('Casa: si apartas eso cada mes, llegarías en enero de 2029.');
    expect(goalPace(goal, -1, '2026-12-11')).toBeNull();
    expect(monthNetText(4_040_00)).toBe('Este mes te sobrarían unos $4,000.');
    expect(checkLine({ month: '2026-11', madeOn: '2026-11-01', predicted: 10_000_00, actual: 11_000_00, hit: 91 })).toBe(
      'En noviembre calculamos que gastarías $10,000.00 y gastaste $11,000.00: acertamos 91 %.',
    );
  });
});
