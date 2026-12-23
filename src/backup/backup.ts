import type { Db, SqlValue } from '../db/types';
import { migrations } from '../db/migrations';
import { getSetting, setSetting } from '../repos/settings';

/**
 * Respaldo completo en un archivo JSON. Es la única forma de sacar los datos del teléfono:
 * no hay nube ni servidor. La persona decide dónde guardarlo (memoria USB, correo a sí misma, etc.).
 */

/** Tablas en orden de dependencias: primero las que no apuntan a otras. */
export const TABLES = [
  'settings',
  'accounts',
  'categories',
  'transactions',
  'msi_purchases',
  'bills',
  'bill_payments',
  'budgets',
  'goals',
  'goal_contributions',
  'goal_investments',
  'tax_years',
  'tax_deductions',
  'recurring',
  'forecast_snapshots',
  'investment_values',
  'invoices',
] as const;

/** Ajuste donde se guarda cuándo fue el último respaldo (no viaja en el archivo). */
export const LAST_BACKUP_KEY = 'last_backup_at';
/** Llave con la que se cifra la copia automática (JSON de `BackupKey`). Vacía o ausente = apagada. */
export const AUTO_BACKUP_KEY = 'auto_backup_key';
/** Cuándo se guardó la última copia automática (fecha ISO). */
export const AUTO_BACKUP_AT = 'auto_backup_at';
/** '1' si el último intento de copia automática falló. */
export const AUTO_BACKUP_FAILED = 'auto_backup_failed';
/** '1' si se pide huella o PIN al abrir. */
export const APP_LOCK_KEY = 'app_lock';

/**
 * Ajustes que son del teléfono y no de los datos: no viajan en el respaldo, y al recuperar uno se quedan como estaban.
 * La llave de la copia automática está aquí sobre todo por seguridad: no debe salir en un archivo sin contraseña.
 */
export const DEVICE_KEYS: readonly string[] = [LAST_BACKUP_KEY, AUTO_BACKUP_KEY, AUTO_BACKUP_AT, AUTO_BACKUP_FAILED, APP_LOCK_KEY];
const deviceKeysSql = DEVICE_KEYS.map((k) => `'${k}'`).join(', ');

/** Cada cuántos días se recuerda hacer un respaldo, en «Para hoy» de Inicio y en Más (no hay aviso del teléfono). */
export const BACKUP_EVERY_DAYS = 7;
/** Con la copia automática al día, cada cuántos días se recuerda sacar una copia del teléfono. */
export const OFF_PHONE_EVERY_DAYS = 30;

/** Contenido del archivo de respaldo: todas las tablas como listas de filas. */
export interface Backup {
  app: 'centavo';
  format: 1;
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, Record<string, SqlValue>[]>;
}

/** Lee todas las tablas de `TABLES` y arma el respaldo. */
export async function exportData(db: Db, now = new Date()): Promise<Backup> {
  const [v] = await db.query<{ user_version: number }>('PRAGMA user_version');
  const tables: Backup['tables'] = {};
  for (const table of TABLES) {
    tables[table] = await db.query<Record<string, SqlValue>>(
      table === 'settings' ? `SELECT * FROM settings WHERE key NOT IN (${deviceKeysSql})` : `SELECT * FROM ${table}`,
    );
  }
  return { app: 'centavo', format: 1, schemaVersion: v?.user_version ?? 0, exportedAt: now.toISOString(), tables };
}

/** Por qué no se pudo leer un respaldo: no es de Centavo, es de una versión más nueva o está dañado. */
export class BackupError extends Error {
  constructor(readonly reason: 'notCentavo' | 'newer' | 'corrupt') {
    super(reason);
  }
}

/** Revisa que el contenido sea un respaldo de Centavo que esta versión de la app puede leer. */
export function parseBackup(value: unknown): Backup {
  const b = value as Partial<Backup> | null;
  if (!b || typeof b !== 'object' || b.app !== 'centavo') throw new BackupError('notCentavo');
  if (b.format !== 1 || typeof b.schemaVersion !== 'number' || !b.tables || typeof b.tables !== 'object') {
    throw new BackupError('corrupt');
  }
  if (b.schemaVersion > migrations.length) throw new BackupError('newer');
  for (const [name, rows] of Object.entries(b.tables)) {
    if (!(TABLES as readonly string[]).includes(name) || !Array.isArray(rows)) throw new BackupError('corrupt');
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new BackupError('corrupt');
      for (const v of Object.values(row)) {
        if (v !== null && typeof v !== 'string' && typeof v !== 'number') throw new BackupError('corrupt');
      }
    }
  }
  return b as Backup;
}

/** Cuántos registros trae, para mostrarlo antes de restaurar. */
export function summarize(b: Backup) {
  const n = (t: string) => b.tables[t]?.length ?? 0;
  return { transactions: n('transactions'), accounts: n('accounts'), bills: n('bills'), goals: n('goals'), exportedAt: b.exportedAt };
}

/**
 * Reemplaza todos los datos por los del respaldo, todo o nada.
 * Un respaldo de una versión anterior funciona: las columnas nuevas toman su valor por omisión.
 */
export async function restoreData(db: Db, backup: Backup): Promise<void> {
  const b = parseBackup(backup);
  const columns = new Map<string, Set<string>>();
  for (const table of TABLES) {
    const info = await db.query<{ name: string }>(`PRAGMA table_info(${table})`);
    columns.set(table, new Set(info.map((c) => c.name)));
  }
  await db.transaction(async () => {
    for (const table of [...TABLES].reverse()) {
      await db.run(table === 'settings' ? `DELETE FROM settings WHERE key NOT IN (${deviceKeysSql})` : `DELETE FROM ${table}`);
    }
    for (const table of TABLES) {
      const known = columns.get(table)!;
      for (const row of b.tables[table] ?? []) {
        if (table === 'settings' && DEVICE_KEYS.includes(String(row.key))) continue;
        // Solo columnas que existen en la tabla: los nombres nunca vienen del archivo sin revisar.
        const cols = Object.keys(row).filter((c) => known.has(c));
        if (cols.length === 0) continue;
        await db.run(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          cols.map((c) => row[c] ?? null),
        );
      }
    }
  });
}

/** Anota que se acaba de hacer un respaldo, para no recordarlo en una semana. */
export async function markBackedUp(db: Db, now = new Date()): Promise<void> {
  await setSetting(db, LAST_BACKUP_KEY, now.toISOString());
}

/** Días desde el último respaldo, o null si nunca se ha respaldado. */
export async function daysSinceBackup(db: Db, now = new Date()): Promise<number | null> {
  const last = await getSetting(db, LAST_BACKUP_KEY);
  if (!last) return null;
  return Math.floor((now.getTime() - new Date(last).getTime()) / 86_400_000);
}

/** Lo que hace falta saber para recordar el respaldo. */
export interface BackupStatus {
  /** Si toca recordarlo. */
  due: boolean;
  /** Días desde el último respaldo que se sacó del teléfono (null = nunca). */
  days: number | null;
  /** La copia automática: apagada, al día o con el último intento fallido. */
  auto: 'off' | 'ok' | 'failed';
}

/**
 * Si conviene recordar respaldar: hay datos y nunca se respaldó o pasó más de una semana. Con la copia automática al
 * día se recuerda cada mes, porque esa copia se queda en el teléfono y se pierde con él.
 */
export async function backupDue(db: Db, now = new Date()): Promise<BackupStatus> {
  const on = !!(await getSetting(db, AUTO_BACKUP_KEY));
  const auto = !on ? 'off' : (await getSetting(db, AUTO_BACKUP_FAILED)) === '1' ? 'failed' : 'ok';
  const days = await daysSinceBackup(db, now);
  if (days !== null) return { due: days >= (auto === 'ok' ? OFF_PHONE_EVERY_DAYS : BACKUP_EVERY_DAYS), days, auto };
  const [row] = await db.query<{ n: number }>(
    'SELECT (SELECT COUNT(*) FROM transactions) + (SELECT COUNT(*) FROM goal_contributions) + (SELECT COUNT(*) FROM bills) AS n',
  );
  return { due: (row?.n ?? 0) > 0, days: null, auto };
}
