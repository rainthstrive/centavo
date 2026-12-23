import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrate } from '../db/migrations';
import { openMemoryDb } from '../db/node';
import { setSetting } from '../repos/settings';
import { getTheme, isDark } from './theme';

describe('modo claro u oscuro', () => {
  it('sigue al teléfono salvo que se elija uno', () => {
    expect([isDark('auto', true), isDark('auto', false)]).toEqual([true, false]);
    expect([isDark('light', true), isDark('dark', false)]).toEqual([false, true]);
  });

  it('empieza como el teléfono y recuerda lo elegido', async () => {
    const db = openMemoryDb();
    await migrate(db);
    expect(await getTheme(db)).toBe('auto');
    await setSetting(db, 'theme', 'dark');
    expect(await getTheme(db)).toBe('dark');
    await setSetting(db, 'theme', 'morado');
    expect(await getTheme(db)).toBe('auto');
  });

  it('las pantallas solo usan colores que tienen versión oscura', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const dark = css.slice(css.indexOf("[data-theme='dark'] {"), css.indexOf('}', css.indexOf("[data-theme='dark'] {")));
    // Se ven bien igual en los dos modos.
    const same = new Set(['emerald-600', 'amber-600']);
    const missing = new Set<string>();
    for (const file of readdirSync('src/ui', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))) {
      const code = readFileSync(`src/ui/${file}`, 'utf8');
      for (const [, color] of code.matchAll(/\b(?:bg|text|border|ring|fill|divide)-((?:stone|emerald|amber|red|sky)-\d+)/g)) {
        if (!same.has(color!) && !dark.includes(`--color-${color}:`)) missing.add(color!);
      }
      expect(code, `${file}: usa bg-surface en lugar de bg-white`).not.toMatch(/bg-white(?! transition)/);
      expect(code, `${file}: el texto de color usa 900 o 950`).not.toMatch(/text-(red|emerald|amber|sky)-800/);
    }
    expect([...missing]).toEqual([]);
  });
});
