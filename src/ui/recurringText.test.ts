import { describe, expect, it } from 'vitest';
import { frequencyText } from './recurringText';

describe('cada cuándo se repite un fijo', () => {
  it('lo dice en palabras', () => {
    expect(frequencyText({ frequency: 'monthly', day: 1 })).toBe('Cada mes, el día 1');
    expect(frequencyText({ frequency: 'fortnightly', day: 0, dates: ['2026-01-09'] })).toBe('Cada 14 días, en viernes');
    expect(frequencyText({ frequency: 'weekly', day: 0, dates: ['2026-12-26'] })).toBe('Cada semana, en sábado');
    expect(frequencyText({ frequency: 'calendar', day: 0, dates: ['2026-01-09'] })).toBe('En las fechas de tu calendario');
  });
});
