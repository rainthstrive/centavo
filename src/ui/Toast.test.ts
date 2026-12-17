/** Pruebas de cuánto se queda un aviso breve en pantalla. */
import { describe, expect, it } from 'vitest';
import { toastDuration } from './Toast';

describe('toastDuration', () => {
  it('da 6 segundos a un aviso corto sin Deshacer', () => {
    expect(toastDuration({ message: 'Listo, lo quitamos' })).toBe(6_000);
  });

  it('da al menos 10 segundos cuando se puede deshacer', () => {
    expect(toastDuration({ message: 'Gasto guardado: $150.00.', onUndo: () => {} })).toBe(10_000);
  });

  it('alarga los avisos con mucho texto para que dé tiempo de leerlos', () => {
    const message =
      'Gasto guardado: $1,200.00, dividido en Súper y despensa $700.00, Farmacia $300.00, Comida fuera $200.00. ' +
      'Ya usaste 95 % de tu límite de Súper y despensa este mes.';
    expect(toastDuration({ message, onUndo: () => {} })).toBeGreaterThan(10_000);
  });
});
