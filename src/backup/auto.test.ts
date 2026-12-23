import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import type { Db } from '../db/types';
import { listAccounts } from '../repos/accounts';
import { getSetting, setSetting } from '../repos/settings';
import { autoBackupState, autoCopyName, KEEP_COPIES, runAutoBackup, turnOffAutoBackup, turnOnAutoBackup } from './auto';
import { APP_LOCK_KEY, AUTO_BACKUP_KEY, backupDue, exportData, markBackedUp, parseBackup, restoreData } from './backup';
import { decryptText, isEncrypted } from './crypto';
import type { CopyStore } from './file';

let db: Db;
let files: Map<string, string>;
let broken: boolean;
const store: CopyStore = {
  async save(name, text) {
    if (broken) throw new Error('sin espacio');
    files.set(name, text);
  },
  list: async () => [...files.keys()],
  remove: async (name) => void files.delete(name),
};
const day = (n: number) => new Date(2026, 11, n, 9, 5);

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
  await seedIfEmpty(db);
  files = new Map();
  broken = false;
});

describe('copia automática', () => {
  it('apagada no guarda nada', async () => {
    expect(await runAutoBackup(db, day(1), store)).toBe('off');
    expect(files.size).toBe(0);
  });

  it('la copia se abre con la contraseña y trae los datos, sin la llave ni la contraseña', async () => {
    expect(await turnOnAutoBackup(db, 'mi clave larga', day(1), store)).toBe(true);
    const file = JSON.parse(files.get('centavo-automatica-2026-12-01-0905.json')!);
    expect(isEncrypted(file)).toBe(true);
    const text = await decryptText(file, 'mi clave larga');
    expect(text).not.toContain(AUTO_BACKUP_KEY);
    expect(parseBackup(JSON.parse(text)).tables.accounts).toHaveLength((await listAccounts(db)).length);
    await expect(decryptText(file, 'otra')).rejects.toThrow();
    expect(await getSetting(db, AUTO_BACKUP_KEY)).not.toContain('mi clave larga');
  });

  it('guarda cada 7 días y conserva las últimas, sin tocar otros archivos', async () => {
    files.set('fotos.json', 'x');
    await turnOnAutoBackup(db, 'mi clave larga', day(1), store);
    expect(await runAutoBackup(db, day(7), store)).toBe('notYet');
    for (const d of [8, 15, 22, 29]) expect(await runAutoBackup(db, day(d), store)).toBe('saved');
    expect(files.has('fotos.json')).toBe(true);
    expect([...files.keys()].filter((n) => n.startsWith('centavo')).sort()).toEqual([8, 15, 22, 29].map((d) => autoCopyName(day(d))));
    expect(KEEP_COPIES).toBe(4);
  });

  it('si falla lo avisa, y reintenta sin esperar otra semana', async () => {
    await turnOnAutoBackup(db, 'mi clave larga', day(1), store);
    broken = true;
    expect(await runAutoBackup(db, day(8), store)).toBe('failed');
    expect((await backupDue(db, day(8))).auto).toBe('failed');
    broken = false;
    expect(await runAutoBackup(db, day(8), store)).toBe('saved');
    expect(await autoBackupState(db)).toEqual({ on: true, failed: false, lastAt: day(8).toISOString() });
  });

  it('si la primera no se puede guardar, queda apagada', async () => {
    broken = true;
    expect(await turnOnAutoBackup(db, 'mi clave larga', day(1), store)).toBe(false);
    expect((await autoBackupState(db)).on).toBe(false);
  });

  it('con ella encendida, sacar una copia del teléfono se recuerda cada mes', async () => {
    await markBackedUp(db, day(1));
    expect((await backupDue(db, day(10))).due).toBe(true);
    await turnOnAutoBackup(db, 'mi clave larga', day(1), store);
    expect((await backupDue(db, day(10))).due).toBe(false);
    expect((await backupDue(db, day(31))).due).toBe(true);
    await turnOffAutoBackup(db);
    expect((await backupDue(db, day(10))).due).toBe(true);
  });
});

describe('ajustes del teléfono', () => {
  it('no viajan en el respaldo, y al recuperar uno se quedan los de este teléfono', async () => {
    const clean = await exportData(db);
    await turnOnAutoBackup(db, 'mi clave larga', day(1), store);
    await setSetting(db, APP_LOCK_KEY, '1');
    const key = await getSetting(db, AUTO_BACKUP_KEY);
    expect(JSON.stringify(await exportData(db))).not.toContain(AUTO_BACKUP_KEY);
    // Un archivo hecho a mano no puede cambiar la llave ni quitar el bloqueo.
    clean.tables.settings!.push({ key: APP_LOCK_KEY, value: '0' }, { key: AUTO_BACKUP_KEY, value: 'x' });
    await restoreData(db, clean);
    expect(await getSetting(db, APP_LOCK_KEY)).toBe('1');
    expect(await getSetting(db, AUTO_BACKUP_KEY)).toBe(key);
  });
});
