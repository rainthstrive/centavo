// Implementación para pruebas con el SQLite que trae Node (node:sqlite).
// Permite probar el esquema y las consultas reales sin emulador ni teléfono.
import { DatabaseSync } from 'node:sqlite';
export function openMemoryDb() {
    const db = new DatabaseSync(':memory:');
    let inTransaction = false;
    return {
        async execute(sql) {
            db.exec(sql);
        },
        async run(sql, params = []) {
            const res = db.prepare(sql).run(...params);
            return { changes: Number(res.changes) };
        },
        async query(sql, params = []) {
            return db.prepare(sql).all(...params);
        },
        async transaction(fn) {
            if (inTransaction)
                return fn();
            inTransaction = true;
            db.exec('BEGIN');
            try {
                const result = await fn();
                db.exec('COMMIT');
                return result;
            }
            catch (err) {
                db.exec('ROLLBACK');
                throw err;
            }
            finally {
                inTransaction = false;
            }
        },
    };
}
