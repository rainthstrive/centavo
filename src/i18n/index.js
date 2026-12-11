import { esMX } from './es-MX';
/** Traducción mínima sin dependencias. Para agregar un idioma, crea otro archivo con las mismas llaves. */
export function t(key) {
    return esMX[key];
}
