import type { Db } from '../db/types';

/**
 * Categorías de gastos e ingresos (Súper, Renta, Sueldo…). Se crean en `db/seed.ts`.
 */

/** Una categoría. `kind` dice si es de gastos o de ingresos. */
export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  icon: string | null;
}

/**
 * Categorías de un tipo, en el orden en que se muestran (el de `seed.ts`). Nunca se reordenan solas,
 * para que cada botón siga en su lugar.
 */
export function listCategories(db: Db, kind: Category['kind']): Promise<Category[]> {
  return db.query<Category>(
    'SELECT id, name, kind, icon FROM categories WHERE kind = ? ORDER BY sort_order, name',
    [kind],
  );
}
