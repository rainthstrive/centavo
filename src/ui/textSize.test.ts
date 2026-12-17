import { beforeEach, describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { setSetting } from '../repos/settings';
import type { Db } from '../db/types';
import { getTextSize, textSizes } from './textSize';

let db: Db;

beforeEach(async () => {
  db = openMemoryDb();
  await migrate(db);
});

describe('tamaño de letra', () => {
  it('ofrece Chico, Normal y Grande, en ese orden', () => {
    expect(textSizes.map((t) => t.label)).toEqual(['Chico', 'Normal', 'Grande']);
  });

  it('empieza en Normal', async () => {
    expect(await getTextSize(db)).toBe('normal');
  });

  it('respeta lo que se eligió', async () => {
    await setSetting(db, 'textSize', 'small');
    expect(await getTextSize(db)).toBe('small');
  });

  it('quien tenía Grande o Muy grande (versiones anteriores) queda en Grande', async () => {
    await setSetting(db, 'textSize', 'xlarge');
    expect(await getTextSize(db)).toBe('large');
    await setSetting(db, 'textSize', 'large');
    expect(await getTextSize(db)).toBe('large');
  });

  it('un valor desconocido vuelve a Normal', async () => {
    await setSetting(db, 'textSize', 'enorme');
    expect(await getTextSize(db)).toBe('normal');
  });
});
