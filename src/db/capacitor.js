import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
const DB_NAME = 'centavo';
/**
 * Abre la base SQLite del dispositivo.
 * - En Android e iOS la base vive en el almacenamiento privado de la app y va cifrada (SQLCipher);
 *   la llave se genera en el dispositivo y el plugin la guarda en Keychain / Keystore.
 * - En el navegador (solo para desarrollo) usa jeep-sqlite sobre IndexedDB, sin cifrado.
 */
export async function openCapacitorDb() {
    const sqlite = new SQLiteConnection(CapacitorSQLite);
    const isWeb = Capacitor.getPlatform() === 'web';
    if (isWeb) {
        const { defineCustomElements } = await import('jeep-sqlite/loader');
        await defineCustomElements(window);
        if (!document.querySelector('jeep-sqlite')) {
            const el = document.createElement('jeep-sqlite');
            el.setAttribute('autoSave', 'true');
            document.body.appendChild(el);
        }
        await customElements.whenDefined('jeep-sqlite');
        await sqlite.initWebStore();
    }
    else {
        const stored = await sqlite.isSecretStored();
        if (!stored.result) {
            await sqlite.setEncryptionSecret(randomSecret());
        }
    }
    await sqlite.checkConnectionsConsistency();
    const existing = await sqlite.isConnection(DB_NAME, false);
    const conn = existing.result
        ? await sqlite.retrieveConnection(DB_NAME, false)
        : await sqlite.createConnection(DB_NAME, !isWeb, isWeb ? 'no-encryption' : 'secret', 1, false);
    await conn.open();
    // En el navegador, jeep-sqlite no guarda en IndexedDB al cerrar una transacción: hay que pedirlo.
    return wrap(conn, isWeb ? () => sqlite.saveToStore(DB_NAME) : async () => { });
}
function wrap(conn, afterCommit) {
    let inTransaction = false;
    return {
        async execute(sql) {
            await conn.execute(sql, false);
        },
        async run(sql, params = []) {
            const res = await conn.run(sql, params, false);
            return { changes: res.changes?.changes ?? 0 };
        },
        async query(sql, params = []) {
            const res = await conn.query(sql, params);
            return (res.values ?? []);
        },
        async transaction(fn) {
            if (inTransaction)
                return fn();
            inTransaction = true;
            await conn.beginTransaction();
            try {
                const result = await fn();
                await conn.commitTransaction();
                await afterCommit();
                return result;
            }
            catch (err) {
                await conn.rollbackTransaction();
                throw err;
            }
            finally {
                inTransaction = false;
            }
        },
    };
}
function randomSecret() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
