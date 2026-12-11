import { describe, expect, it } from 'vitest';
import { barWidth, changeText } from './wealthText';
import { annualText } from './investmentText';

describe('textos de patrimonio', () => {
  it('cambio desde el mes pasado', () => {
    expect(changeText(300_00, '2026-11')!.text).toBe('Desde el cierre de noviembre subió $300.00');
    expect(changeText(-50_00, '2026-11')!.text).toBe('Desde el cierre de noviembre bajó $50.00');
    expect(changeText(0, '2026-11')!.text).toBe('Desde el cierre de noviembre sigue igual');
    expect(changeText(null, null)).toBeNull();
  });

  it('barras', () => {
    expect(barWidth(50, 100)).toBe(50);
    expect(barWidth(1, 1000)).toBe(2);
    expect(barWidth(-5, 100)).toBe(0);
  });

  it('rendimiento al año', () => {
    expect(annualText(1025)).toBe('Rinde cerca de 10.3 % al año');
    expect(annualText(-300)).toBe('Pierde cerca de 3.0 % al año');
    expect(annualText(null)).toBeNull();
  });
});
