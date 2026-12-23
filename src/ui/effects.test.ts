import { describe, expect, it } from 'vitest';
import { migrate } from '../db/migrations';
import { openMemoryDb } from '../db/node';
import { setSetting } from '../repos/settings';
import { getEffects, soundNotes } from './effects';

describe('animaciones y sonidos', () => {
  it('empiezan encendidos y cada uno se apaga por su lado', async () => {
    const db = openMemoryDb();
    await migrate(db);
    expect(await getEffects(db)).toEqual({ animations: true, sounds: true });
    await setSetting(db, 'sounds', '0');
    expect(await getEffects(db)).toEqual({ animations: true, sounds: false });
  });

  it('ningún sonido dura más de un segundo', () => {
    for (const notes of Object.values(soundNotes)) expect(Math.max(...notes.map((n) => n.at))).toBeLessThan(0.7);
  });
});
