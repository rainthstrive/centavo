import type { Db } from '../db/types';
import { getSetting, setSetting } from '../repos/settings';

/**
 * Tamaño de letra de la app, elegido en Más. Se suma al tamaño de letra del teléfono (no lo reemplaza), así que
 * quien no sabe cambiar los ajustes de Android también puede agrandarla desde aquí.
 */

/** Los tres tamaños que se ofrecen. */
export type TextSize = 'normal' | 'large' | 'xlarge';

/** Nombre de cada tamaño y cuánto mide la letra base: 18, 20 y 22 px (con el tamaño normal del teléfono). */
export const textSizes: { value: TextSize; label: string; rootPercent: string }[] = [
  { value: 'normal', label: 'Normal', rootPercent: '112.5%' },
  { value: 'large', label: 'Grande', rootPercent: '125%' },
  { value: 'xlarge', label: 'Muy grande', rootPercent: '137.5%' },
];

const KEY = 'textSize';

/** El tamaño guardado; 'normal' si nunca se ha elegido. */
export async function getTextSize(db: Db): Promise<TextSize> {
  const saved = await getSetting(db, KEY);
  return textSizes.some((t) => t.value === saved) ? (saved as TextSize) : 'normal';
}

/** Cambia la letra de toda la app al momento (todo está medido en `rem`, así que crece parejo). */
export function applyTextSize(size: TextSize): void {
  document.documentElement.style.fontSize = textSizes.find((t) => t.value === size)!.rootPercent;
}

/** Guarda el tamaño elegido y lo aplica. */
export async function setTextSize(db: Db, size: TextSize): Promise<void> {
  await setSetting(db, KEY, size);
  applyTextSize(size);
}
