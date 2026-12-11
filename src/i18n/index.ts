import { esMX } from './es-MX';

/**
 * Acceso a los textos fijos de la app. Hoy solo hay español de México (`es-MX.ts`).
 */

/** Nombre de cada texto, por ejemplo 'home.title'. TypeScript avisa si se escribe uno que no existe. */
export type MessageKey = keyof typeof esMX;

/** Traducción mínima sin dependencias. Para agregar un idioma, crea otro archivo con las mismas llaves. */
export function t(key: MessageKey): string {
  return esMX[key];
}
