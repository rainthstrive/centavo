/**
 * Lectura y escritura de CSV sin dependencias. Acepta lo que exportan Excel y los bancos en México:
 * separador coma, punto y coma o tabulador; comillas dobles; saltos de línea dentro de comillas; BOM.
 */

export const MAX_CSV_BYTES = 2_000_000;

function detectDelimiter(text: string): string {
  // Se cuenta en la primera línea fuera de comillas.
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === '\n' || ch === '\r')) break;
    else if (!quoted && ch in counts) counts[ch]!++;
  }
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]!;
  return n > 0 ? best : ',';
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const sep = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === sep) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  // Renglones vacíos fuera.
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/**
 * Un texto que empieza con = + - @ se abriría como fórmula en Excel (inyección de fórmulas).
 * Se antepone un apóstrofo, que Excel no muestra.
 */
function safeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function quote(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Celdas de texto pasan por `safeText`; los números se escriben tal cual. */
export function toCsv(rows: (string | number)[][]): string {
  const lines = rows.map((r) => r.map((c) => (typeof c === 'number' ? String(c) : quote(safeText(c)))).join(','));
  // BOM para que Excel reconozca los acentos.
  return `﻿${lines.join('\r\n')}\r\n`;
}
