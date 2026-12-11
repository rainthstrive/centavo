import { describe, expect, it } from 'vitest';
import { contributedText, gainText, pctText, valuedText } from './investmentText';

describe('textos de inversiones', () => {
  it('porcentaje con signo y un decimal', () => {
    expect(pctText(250)).toBe('+2.5 %');
    expect(pctText(-125)).toBe('−1.3 %');
    expect(pctText(0)).toBe('0.0 %');
  });

  it('ganancia en palabras', () => {
    expect(gainText({ gain: 250_00, gainBp: 250 }).text).toBe('Has ganado $250.00 (+2.5 %)');
    expect(gainText({ gain: -500_00, gainBp: -500 }).text).toBe('Va perdiendo $500.00 (−5.0 %)');
    expect(gainText({ gain: 0, gainBp: 0 }).text).toBe('Ni gana ni pierde');
    expect(gainText({ gain: 500_00, gainBp: null }).text).toBe('Has ganado $500.00');
  });

  it('aportado y fecha del valor', () => {
    expect(contributedText(10_000_00)).toBe('Has puesto $10,000.00');
    expect(contributedText(-500_00)).toBe('Ya sacaste $500.00 más de lo que pusiste');
    expect(valuedText('2026-12-01')).toBe('Valor anotado el 1 de diciembre de 2026');
    expect(valuedText(null)).toMatch(/Aún no anotas/);
  });
});
