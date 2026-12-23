import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import type { Db } from '../db/types';
import { getSetting, setSetting } from '../repos/settings';

/**
 * Modo claro u oscuro, elegido en Más. «Como el teléfono» sigue el ajuste del sistema y cambia con él.
 * Los colores del modo oscuro están en `index.css`, en `[data-theme='dark']`.
 */

/** Lo que se puede elegir. */
export type Theme = 'auto' | 'light' | 'dark';

/** Las opciones con su nombre, en el orden en que se muestran. */
export const themes: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'Como el teléfono' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
];

const KEY = 'theme';
let current: Theme = 'auto';

/** Si toca verse oscuro, según lo elegido y cómo está el teléfono. */
export function isDark(theme: Theme, phoneIsDark: boolean): boolean {
  return theme === 'dark' || (theme === 'auto' && phoneIsDark);
}

const phoneDark = () => window.matchMedia('(prefers-color-scheme: dark)');

/** Pinta la app con el modo elegido, junto con los iconos de la barra de estado (hora, batería). */
export function applyTheme(theme: Theme): void {
  current = theme;
  const dark = isDark(theme, phoneDark().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // En el teléfono la app llega hasta la barra de estado: sus iconos deben contrastar con el fondo.
  // `Dark` significa «para fondo oscuro», o sea iconos claros.
  if (Capacitor.isNativePlatform()) {
    SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch((err) => console.error(err));
  }
}

/** Al arrancar, antes de abrir la base: usa el modo del teléfono (para no deslumbrar) y sigue sus cambios. */
export function startTheme(): void {
  applyTheme('auto');
  phoneDark().addEventListener('change', () => applyTheme(current));
}

/** El modo guardado; 'auto' si nunca se ha elegido. */
export async function getTheme(db: Db): Promise<Theme> {
  const saved = await getSetting(db, KEY);
  return themes.some((t) => t.value === saved) ? (saved as Theme) : 'auto';
}

/** Guarda el modo y lo aplica. */
export async function setTheme(db: Db, theme: Theme): Promise<void> {
  applyTheme(theme);
  await setSetting(db, KEY, theme);
}
