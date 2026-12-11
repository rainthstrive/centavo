import type { Db } from './types';
import { newId } from './id';

/**
 * Datos con los que arranca una base nueva: categorías comunes en México y una cuenta de Efectivo.
 */

/** Categorías iniciales pensadas para México. El usuario puede editarlas. */
export const defaultCategories: { name: string; kind: 'expense' | 'income'; icon: string }[] = [
  { name: 'Súper y despensa', kind: 'expense', icon: '🛒' },
  { name: 'Comida fuera', kind: 'expense', icon: '🌮' },
  { name: 'Transporte y gasolina', kind: 'expense', icon: '⛽' },
  { name: 'Renta o hipoteca', kind: 'expense', icon: '🏠' },
  { name: 'Luz (CFE)', kind: 'expense', icon: '💡' },
  { name: 'Agua', kind: 'expense', icon: '🚰' },
  { name: 'Gas', kind: 'expense', icon: '🔥' },
  { name: 'Internet y teléfono', kind: 'expense', icon: '📶' },
  { name: 'Salud y farmacia', kind: 'expense', icon: '💊' },
  { name: 'Escuela y colegiaturas', kind: 'expense', icon: '🎒' },
  { name: 'Ropa', kind: 'expense', icon: '👕' },
  { name: 'Entretenimiento', kind: 'expense', icon: '🎬' },
  { name: 'Otros gastos', kind: 'expense', icon: '📦' },
  { name: 'Sueldo', kind: 'income', icon: '💼' },
  { name: 'Aguinaldo', kind: 'income', icon: '🎁' },
  { name: 'Otros ingresos', kind: 'income', icon: '💰' },
];

/** Crea categorías y una cuenta de efectivo la primera vez que se abre la app. */
export async function seedIfEmpty(db: Db, now = new Date()): Promise<void> {
  const [row] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
  if ((row?.n ?? 0) > 0) return;
  await db.transaction(async () => {
    for (const [i, c] of defaultCategories.entries()) {
      await db.run(
        'INSERT INTO categories (id, name, kind, icon, sort_order) VALUES (?, ?, ?, ?, ?)',
        [newId(), c.name, c.kind, c.icon, i],
      );
    }
    await db.run(
      "INSERT INTO accounts (id, name, type, currency, created_at) VALUES (?, 'Efectivo', 'cash', 'MXN', ?)",
      [newId(), now.toISOString()],
    );
  });
}
