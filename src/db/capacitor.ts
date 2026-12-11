import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { Db, SqlValue } from './types';

/**
 * Implementación de `Db` para la app real, con el plugin @capacitor-community/sqlite.
 */

/** Nombre del archivo de la base en el teléfono. */
const DB_NAME = 'centavo';

/**
 * Abre la base SQLite del dispositivo.
 * - En Android e iOS la base vive en el almacenamiento privado de la app y va cifrada (SQLCipher);
 *   la llave se genera en el dispositivo y el plugin la guarda en Keychain / Keystore.
 * - En el navegador (solo para desarrollo) usa jeep-sqlite sobre IndexedDB, sin cifrado.
 */
export async function openCapacitorDb(): Promise<Db> {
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
  } else {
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
  // En el navegador, jeep-sqlite no guarda en IndexedDB por sí solo: hay que pedirlo tras cada cambio confirmado.
  return wrap(conn, isWeb ? () => sqlite.saveToStore(DB_NAME) : async () => {});
}

/** Adapta la conexión del plugin a la interfaz `Db`. `afterCommit` se llama tras cada cambio confirmado. */
function wrap(conn: SQLiteDBConnection, afterCommit: () => Promise<void>): Db {
  let inTransaction = false;
  return {
    async execute(sql) {
      await conn.execute(sql, false);
      if (!inTransaction) await afterCommit();
    },
    async run(sql, params: SqlValue[] = []) {
      const res = await conn.run(sql, params, false);
      if (!inTransaction) await afterCommit();
      return { changes: res.changes?.changes ?? 0 };
    },
    async query<T>(sql: string, params: SqlValue[] = []) {
      const res = await conn.query(sql, params);
      return (res.values ?? []) as T[];
    },
    async transaction<T>(fn: () => Promise<T>) {
      if (inTransaction) return fn();
      inTransaction = true;
      await conn.beginTransaction();
      try {
        const result = await fn();
        await conn.commitTransaction();
        await afterCommit();
        return result;
      } catch (err) {
        await conn.rollbackTransaction();
        throw err;
      } finally {
        inTransaction = false;
      }
    },
  };
}

/** Llave aleatoria de 32 bytes para cifrar la base. Se crea una sola vez por teléfono. */
function randomSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
