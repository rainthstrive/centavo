import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import type { Db } from '../db/types';

/** Lo que contestaría el teléfono. */
const phone = vi.hoisted(() => ({ secure: true, ok: true }));
vi.mock('../device/centavo', () => ({
  hasCentavoPlugin: () => true,
  centavo: { hasScreenLock: async () => ({ value: phone.secure }), unlock: async () => ({ ok: phone.ok }), hideInRecents: async () => {} },
}));
const { askUnlock, loadAppLock, LOCK_AFTER, setAppLock, shouldLock } = await import('./appLock');

let db: Db;
beforeEach(async () => {
  Object.assign(phone, { secure: true, ok: true });
  db = openMemoryDb();
  await migrate(db);
  await loadAppLock(db);
});

describe('bloqueo con huella o PIN', () => {
  it('empieza apagado y nunca bloquea', async () => {
    expect(await loadAppLock(db)).toBe(false);
    expect(shouldLock(0, 10 * LOCK_AFTER)).toBe(false);
  });

  it('encendido, bloquea después de un rato fuera', async () => {
    expect(await setAppLock(db, true)).toBe('ok');
    expect(await loadAppLock(db)).toBe(true);
    expect(shouldLock(0, LOCK_AFTER - 1)).toBe(false);
    expect(shouldLock(0, LOCK_AFTER)).toBe(true);
    expect(shouldLock(10 * LOCK_AFTER, 0)).toBe(true);
    expect(shouldLock(null, LOCK_AFTER)).toBe(false);
  });

  it('para encenderlo o apagarlo hay que confirmar', async () => {
    phone.ok = false;
    expect(await setAppLock(db, true)).toBe('cancelled');
    expect(await loadAppLock(db)).toBe(false);
    phone.ok = true;
    await setAppLock(db, true);
    phone.ok = false;
    expect(await setAppLock(db, false)).toBe('cancelled');
    expect(await loadAppLock(db)).toBe(true);
  });

  it('sin PIN en el teléfono no se enciende, y si se quitó después no deja fuera a nadie', async () => {
    phone.secure = false;
    expect(await setAppLock(db, true)).toBe('noLock');
    phone.secure = true;
    await setAppLock(db, true);
    phone.secure = false;
    expect(await askUnlock()).toBe('noLock');
    expect(await setAppLock(db, false)).toBe('ok');
  });
});
