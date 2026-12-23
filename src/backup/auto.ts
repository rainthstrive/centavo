import type { Db } from '../db/types';
import { getSetting, setSetting } from '../repos/settings';
import { AUTO_BACKUP_AT, AUTO_BACKUP_FAILED, AUTO_BACKUP_KEY, BACKUP_EVERY_DAYS, exportData } from './backup';
import { encryptWithKey, makeBackupKey, type BackupKey } from './crypto';
import { autoCopies, type CopyStore } from './file';

/**
 * Copia automática: cada semana, al abrir la app, guarda un respaldo cifrado en Documentos/Centavo del teléfono.
 * Protege si la app falla, se borra o se desinstala por error; no si se pierde el teléfono, y así se dice en pantalla.
 * No se guarda la contraseña, solo la llave que sale de ella, dentro de la base cifrada.
 */

/** Cuántas copias se conservan; las más viejas se borran. */
export const KEEP_COPIES = 4;

/** Cómo va la copia automática. `lastAt` es la fecha ISO de la última que sí se guardó. */
export interface AutoBackupState {
  on: boolean;
  lastAt: string | null;
  failed: boolean;
}

/** Lee si está encendida, cuándo fue la última y si el último intento falló. */
export async function autoBackupState(db: Db): Promise<AutoBackupState> {
  return {
    on: !!(await getSetting(db, AUTO_BACKUP_KEY)),
    lastAt: (await getSetting(db, AUTO_BACKUP_AT)) || null,
    failed: (await getSetting(db, AUTO_BACKUP_FAILED)) === '1',
  };
}

/** La enciende con una contraseña y guarda la primera copia. Si no se pudo guardar, se queda apagada y devuelve false. */
export async function turnOnAutoBackup(db: Db, password: string, now = new Date(), store: CopyStore = autoCopies): Promise<boolean> {
  await setSetting(db, AUTO_BACKUP_KEY, JSON.stringify(await makeBackupKey(password)));
  await setSetting(db, AUTO_BACKUP_AT, '');
  if ((await runAutoBackup(db, now, store)) === 'saved') return true;
  await turnOffAutoBackup(db);
  return false;
}

/** La apaga y olvida la llave. Las copias ya guardadas se quedan en el teléfono. */
export async function turnOffAutoBackup(db: Db): Promise<void> {
  await setSetting(db, AUTO_BACKUP_KEY, '');
  await setSetting(db, AUTO_BACKUP_FAILED, '0');
}

/** Para que abrir la app y volver a ella al mismo tiempo no guarden dos copias. */
let running = false;

/**
 * Guarda una copia si está encendida y ya toca (7 días, o el último intento falló). Se llama al abrir la app y al
 * volver a ella. Nunca lanza un error: si no se pudo, lo anota para avisar en «Para hoy».
 */
export async function runAutoBackup(db: Db, now = new Date(), store: CopyStore = autoCopies): Promise<'off' | 'notYet' | 'saved' | 'failed'> {
  if (running) return 'notYet';
  running = true;
  try {
    const saved = await getSetting(db, AUTO_BACKUP_KEY);
    if (!saved) return 'off';
    const { lastAt, failed } = await autoBackupState(db);
    // Con el reloj atrasado la última copia queda «en el futuro»: también toca.
    const days = lastAt ? (now.getTime() - new Date(lastAt).getTime()) / 86_400_000 : Infinity;
    if (!failed && days >= 0 && days < BACKUP_EVERY_DAYS) return 'notYet';
    try {
      const file = await encryptWithKey(JSON.stringify(await exportData(db, now)), JSON.parse(saved) as BackupKey);
      await store.save(autoCopyName(now), JSON.stringify(file));
    } catch (err) {
      console.error(err);
      await setSetting(db, AUTO_BACKUP_FAILED, '1');
      return 'failed';
    }
    await setSetting(db, AUTO_BACKUP_AT, now.toISOString());
    await setSetting(db, AUTO_BACKUP_FAILED, '0');
    // La copia nueva ya está; si no se pueden borrar las viejas (son de una instalación anterior), no pasa nada.
    await prune(store).catch((err) => console.error(err));
    return 'saved';
  } finally {
    running = false;
  }
}

/** Nombre con fecha y hora local, para que ordenarlos por nombre sea ordenarlos por fecha. */
export function autoCopyName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `centavo-automatica-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.json`;
}

/** Deja solo las `KEEP_COPIES` más recientes. Solo toca archivos con el nombre que pone esta app. */
async function prune(store: CopyStore): Promise<void> {
  const names = (await store.list()).filter((n) => /^centavo-automatica-\d{4}-\d{2}-\d{2}-\d{4}\.json$/.test(n)).sort();
  for (const name of names.slice(0, -KEEP_COPIES)) await store.remove(name);
}
