/** Valores que SQLite acepta como parámetros. */
export type SqlValue = string | number | null;

/**
 * Interfaz mínima de base de datos que usa toda la app.
 * Hay dos implementaciones: la nativa (Capacitor SQLite) y la de pruebas (node:sqlite).
 */
export interface Db {
  /** Ejecuta uno o varios enunciados sin parámetros (migraciones). */
  execute(sql: string): Promise<void>;
  /** Ejecuta un enunciado con parámetros y devuelve cuántas filas cambió. */
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number }>;
  /** Devuelve las filas de una consulta. */
  query<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** Ejecuta varias operaciones como una sola: todas o ninguna. */
  transaction<T>(fn: () => Promise<T>): Promise<T>;
}
