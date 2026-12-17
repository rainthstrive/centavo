import { fitFontSize } from './fitText';

/**
 * La cantidad grande de una tarjeta («Tienes hoy», «Debes hoy», «Valen hoy»…). Se ve del tamaño de siempre y,
 * si la cantidad es tan larga que no cabe (por ejemplo $1,000,000.00 con letra grande), se encoge lo justo para
 * quedar en una línea. Si ni así cabe, se parte en dos líneas en vez de salirse de la tarjeta.
 * `maxRem` es el tamaño normal en rem: 3 equivale a `text-5xl`, 2.25 a `text-4xl` y 1.875 a `text-3xl`.
 */
export function BigAmount({ text, maxRem = 2.25, className = '' }: { text: string; maxRem?: number; className?: string }) {
  return (
    <div className="@container">
      <p
        className={`font-bold leading-[1.15] [overflow-wrap:anywhere] ${className}`}
        style={{ fontSize: fitFontSize(text, maxRem) }}
      >
        {text}
      </p>
    </div>
  );
}
