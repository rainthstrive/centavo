// Implementación para pruebas con el SQLite que trae Node (node:sqlite).
// Permite probar el esquema y las consultas reales sin emulador ni teléfono.
import { DatabaseSync } from 'node:sqlite';
import type { Db, SqlValue } from './types';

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
