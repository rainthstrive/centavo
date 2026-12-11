import type { Db } from '../db/types';

/**
 * Ajustes sueltos de la app guardados como llave y valor de texto (por ejemplo, el paso de la bienvenida
 * o la fecha del último respaldo).
 */

/** Valor de un ajuste, o null si nunca se ha guardado. */
export async function getSetting(db: Db, key: string): Promise<string | null> {
  const [row] = await db.query<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row?.value ?? null;
}

/** Guarda un ajuste; si ya existía, lo reemplaza. */
export async function setSetting(db: Db, key: string, value: string): Promise<void> {
  await db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);
}
