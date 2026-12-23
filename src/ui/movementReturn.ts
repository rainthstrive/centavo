/**
 * Cómo se regresa de editar un movimiento a la lista de Mis movimientos: con los mismos filtros, en el mes donde
 * quedó, abierto en ese movimiento y con el aviso de «Cambios guardados» (el aviso y su Deshacer viven en la lista,
 * porque un aviso se quita al cambiar de pantalla).
 */
import type { MovementUndo } from '../repos/transactions';

/** Lo que Mis movimientos recibe al regresar de editar, en el estado de la navegación. */
export interface MovementsReturnState {
  /** Movimiento que se abre y se trae a la vista. */
  focusId: string;
  /** Si se guardó algo: el texto del aviso y lo necesario para deshacer. */
  saved?: { message: string; undo: MovementUndo };
}

/**
 * Dirección y estado para regresar. `search` son los filtros que había (`?ver=gastos`), `month` el mes del
 * movimiento y `thisMonth` el actual, los dos 'YYYY-MM' (el actual no se escribe en la dirección).
 */
export function movementsReturn(r: MovementsReturnState & { search: string; month: string; thisMonth: string }): {
  to: string;
  state: MovementsReturnState;
} {
  const params = new URLSearchParams(r.search);
  if (r.month === r.thisMonth) params.delete('mes');
  else params.set('mes', r.month);
  const query = params.toString();
  return { to: `/movimientos${query ? `?${query}` : ''}`, state: { focusId: r.focusId, saved: r.saved } };
}
