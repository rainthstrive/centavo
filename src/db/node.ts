import { DatabaseSync } from 'node:sqlite';
import type { Db, SqlValue } from './types';

/**
 * Implementación de `Db` para pruebas con el SQLite que trae Node (`node:sqlite`).
 * Permite probar el esquema y las consultas reales sin emulador ni teléfono: cada prueba abre una base
 * nueva en memoria, así ninguna depende de otra.
 */

/** Base vacía en memoria. Después hay que llamar `migrate` (y `seedIfEmpty` si se necesitan categorías). */
export function openMemoryDb(): Db {
  const db = new DatabaseSync(':memory:');
  let inTransaction = false;
  return {
    async execute(sql) {
      db.exec(sql);
    },
    async run(sql, params: SqlValue[] = []) {
      const res = db.prepare(sql).run(...params);
      return { changes: Number(res.changes) };
    },
    async query<T>(sql: string, params: SqlValue[] = []) {
      return db.prepare(sql).all(...params) as T[];
    },
    /** Las transacciones anidadas se juntan en la de afuera: si algo falla, se deshace todo. */
    async transaction<T>(fn: () => Promise<T>) {
      if (inTransaction) return fn();
      inTransaction = true;
      db.exec('BEGIN');
      try {
        const result = await fn();
        db.exec('COMMIT');
        return result;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      } finally {
        inTransaction = false;
      }
    },
  };
}
