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
/** Cada cuántos días se recuerda hacer un respaldo, en «Para hoy» de Inicio y en Más (no hay aviso del teléfono). */
export const BACKUP_EVERY_DAYS = 7;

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
    // La fecha del último respaldo es del teléfono, no de los datos.
    tables[table] = await db.query<Record<string, SqlValue>>(
      table === 'settings' ? `SELECT * FROM settings WHERE key <> '${LAST_BACKUP_KEY}'` : `SELECT * FROM ${table}`,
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
  const lastBackup = await getSetting(db, LAST_BACKUP_KEY);
  await db.transaction(async () => {
    for (const table of [...TABLES].reverse()) await db.run(`DELETE FROM ${table}`);
    for (const table of TABLES) {
      const known = columns.get(table)!;
      for (const row of b.tables[table] ?? []) {
        // Solo columnas que existen en la tabla: los nombres nunca vienen del archivo sin revisar.
        const cols = Object.keys(row).filter((c) => known.has(c));
        if (cols.length === 0) continue;
        await db.run(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          cols.map((c) => row[c] ?? null),
        );
      }
    }
    if (lastBackup) await setSetting(db, LAST_BACKUP_KEY, lastBackup);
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

/** Si conviene recordar respaldar: hay datos y nunca se respaldó o pasó más de una semana. */
export async function backupDue(db: Db, now = new Date()): Promise<{ due: boolean; days: number | null }> {
  const days = await daysSinceBackup(db, now);
  if (days !== null) return { due: days >= BACKUP_EVERY_DAYS, days };
  const [row] = await db.query<{ n: number }>(
    'SELECT (SELECT COUNT(*) FROM transactions) + (SELECT COUNT(*) FROM goal_contributions) + (SELECT COUNT(*) FROM bills) AS n',
  );
  return { due: (row?.n ?? 0) > 0, days: null };
}
