import type { Db } from '../db/types';
import { getSetting, setSetting } from '../repos/settings';

/**
 * Tamaño de letra de la app, elegido en Más. Se suma al tamaño de letra del teléfono (no lo reemplaza), así que
 * quien no sabe cambiar los ajustes de Android también puede agrandarla desde aquí.
 */

/** Los tres tamaños que se ofrecen. */
export type TextSize = 'small' | 'normal' | 'large';

/**
 * Nombre de cada tamaño y cuánto mide la letra base: 16, 18 y 22 px (con el tamaño normal del teléfono).
 * Normal (18 px) es el de siempre; Chico es para quien prefiere ver más en la pantalla.
 */
export const textSizes: { value: TextSize; label: string; rootPercent: string }[] = [
  { value: 'small', label: 'Chico', rootPercent: '100%' },
  { value: 'normal', label: 'Normal', rootPercent: '112.5%' },
  { value: 'large', label: 'Grande', rootPercent: '137.5%' },
];

/**
 * Hasta la versión 0.14 los tamaños eran Normal, Grande (20 px) y Muy grande (22 px). Quien eligió Muy grande
 * se queda con Grande, que ahora mide lo mismo; quien eligió Grande también pasa a Grande, que es el más parecido.
 */
const OLD_SIZES: Record<string, TextSize> = { xlarge: 'large' };

const KEY = 'textSize';

/** El tamaño guardado; 'normal' si nunca se ha elegido. */
export async function getTextSize(db: Db): Promise<TextSize> {
  const raw = await getSetting(db, KEY);
  const saved = raw !== null && raw in OLD_SIZES ? OLD_SIZES[raw] : raw;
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
