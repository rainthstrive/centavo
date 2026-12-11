import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';

describe('csv', () => {
  it('lee comillas, comas y saltos de línea dentro de comillas, BOM y CRLF', () => {
    const text = '﻿Fecha,Descripción,Importe\r\n2026-12-01,"OXXO, sucursal ""Centro""",-45.50\r\n2026-12-02,"Renta\ndiciembre",-7500\r\n\r\n';
    expect(parseCsv(text)).toEqual([
      ['Fecha', 'Descripción', 'Importe'],
      ['2026-12-01', 'OXXO, sucursal "Centro"', '-45.50'],
      ['2026-12-02', 'Renta\ndiciembre', '-7500'],
    ]);
  });

  it('detecta punto y coma y tabulador', () => {
    expect(parseCsv('a;b\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('escribe con BOM, comillas y sin fórmulas', () => {
    const out = toCsv([
      ['Nota', 'Importe'],
      ['=HYPERLINK("x")', -12.5],
      ['Tacos, "El Güero"', 80],
    ]);
    expect(out.startsWith('﻿')).toBe(true);
    expect(parseCsv(out)).toEqual([
      ['Nota', 'Importe'],
      [`'=HYPERLINK("x")`, '-12.5'],
      ['Tacos, "El Güero"', '80'],
    ]);
  });
});
