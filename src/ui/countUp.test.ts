import { describe, expect, it } from 'vitest';
import { countStep } from './countUp';

describe('cantidad que corre', () => {
  it('empieza cerca de la anterior, llega exacta y no cambia los centavos en el camino', () => {
    expect(countStep(1000_00, 850_50, 1)).toBe(850_50);
    expect(Math.abs(countStep(1000_00, 850_50, 0) - 1000_00)).toBeLessThan(100);
    for (const p of [0, 0.2, 0.5, 0.9]) expect(countStep(1000_00, 850_50, p) % 100).toBe(50);
  });
  it('siempre va hacia el nuevo valor, también al subir', () => {
    const steps = [0, 0.25, 0.5, 0.75, 1].map((p) => countStep(0, 500_00, p));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });
});
