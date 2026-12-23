import { describe, expect, it } from 'vitest';
import { movementsReturn } from './movementReturn';

describe('regresar a Mis movimientos', () => {
  it('conserva los filtros y va al mes donde quedó el movimiento', () => {
    const r = movementsReturn({ search: '?ver=gastos', month: '2026-11', thisMonth: '2026-12', focusId: 'a' });
    expect(r).toEqual({ to: '/movimientos?ver=gastos&mes=2026-11', state: { focusId: 'a', saved: undefined } });
  });
  it('el mes actual no se escribe', () => {
    expect(movementsReturn({ search: '?mes=2026-11', month: '2026-12', thisMonth: '2026-12', focusId: 'a' }).to).toBe('/movimientos');
  });
});
