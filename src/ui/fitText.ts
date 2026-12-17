/**
 * Ayuda para que las cantidades grandes («$1,000,000.00» o más) quepan en el ancho del teléfono con cualquier
 * tamaño de letra, sin salirse de su tarjeta ni empujar la pantalla hacia los lados.
 */

/**
 * Ancho aproximado de un texto en «em» (1 em = el tamaño de la letra), pensado para cantidades en negritas:
 * dígitos y signos anchos cuentan más que comas, puntos y espacios. Se calcula un poco de más a propósito,
 * para que lo que se encoge siempre quepa.
 */
export function textWidthEm(text: string): number {
  let em = 0;
  for (const ch of text) {
    if (/[0-9$]/.test(ch)) em += 0.66;
    else if (/[,.'\s]/.test(ch)) em += 0.3;
    else if (/[−\-+]/.test(ch)) em += 0.66;
    else em += 0.7;
  }
  return Math.max(em, 1);
}

/**
 * Tamaño de letra (valor CSS de `font-size`) para que `text` quepa en una línea del contenedor más cercano marcado
 * con la clase `@container`. Nunca pasa de `maxRem` (el tamaño de siempre, que ya crece con el tamaño de letra
 * elegido) y nunca baja de `minRem`; si aun así no cabe, quien lo usa debe dejar que el texto se parta.
 * `reserve` es espacio del contenedor que ocupa otra cosa en la misma línea (por ejemplo el «$» de un campo).
 */
export function fitFontSize(text: string, maxRem: number, minRem = 1.25, reserve = '0px'): string {
  const em = textWidthEm(text).toFixed(2);
  return `max(${minRem}rem, min(${maxRem}rem, calc((100cqi - ${reserve}) / ${em})))`;
}
