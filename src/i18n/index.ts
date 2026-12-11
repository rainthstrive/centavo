import { esMX } from './es-MX';

export type MessageKey = keyof typeof esMX;

/** Traducción mínima sin dependencias. Para agregar un idioma, crea otro archivo con las mismas llaves. */
export function t(key: MessageKey): string {
  return esMX[key];
}
