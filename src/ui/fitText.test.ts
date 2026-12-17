import { describe, expect, it } from 'vitest';
import { fitFontSize, textWidthEm } from './fitText';

describe('cantidades que caben', () => {
  it('una cantidad más larga mide más', () => {
    expect(textWidthEm('$1,000,000.00')).toBeGreaterThan(textWidthEm('$1,000'));
  });

  it('las comas y puntos cuentan menos que los dígitos', () => {
    expect(textWidthEm('1,0')).toBeLessThan(textWidthEm('100'));
  });

  it('el tamaño nunca pasa del de siempre ni baja del mínimo', () => {
    expect(fitFontSize('$1,000,000.00', 3)).toBe('max(1.25rem, min(3rem, calc((100cqi - 0px) / 7.50)))');
  });
});
