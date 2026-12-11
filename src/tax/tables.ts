import type { Cents } from '../money/money';

/**
 * Datos fiscales por ejercicio. Se actualizan una vez al año con lo que publica el DOF.
 * Todo en centavos; porcentajes en puntos base (1.92 % = 192).
 *
 * Fuentes 2026:
 * - Tarifa anual art. 152 LISR: Anexo 8 de la RMF 2026 (DOF 28-dic-2025).
 * - UMA 2026: INEGI, comunicado 1/26 (vigente desde el 1-feb-2026). Diaria 117.31, anual 42,794.64.
 * - Colegiaturas: Decreto de estímulos fiscales (DOF 26-dic-2013), topes por alumno y nivel.
 */
export interface TariffRow {
  lower: Cents;
  fixed: Cents;
  rateBp: number;
}

/** Datos fiscales de un año. */
export interface TaxYear {
  year: number;
  annualTariff: TariffRow[];
  umaDaily: Cents;
  umaAnnual: Cents;
  /** Ingreso a partir del cual un asalariado está obligado a declarar (art. 98 III e LISR). */
  mustFileAbove: Cents;
  tuitionCaps: Record<TuitionLevel, Cents>;
}

/** Niveles escolares con tope propio de colegiaturas. */
export type TuitionLevel = 'preescolar' | 'primaria' | 'secundaria' | 'tecnico' | 'bachillerato';

const tuitionCaps: Record<TuitionLevel, Cents> = {
  preescolar: 14_200_00,
  primaria: 12_900_00,
  secundaria: 19_900_00,
  tecnico: 17_100_00,
  bachillerato: 24_500_00,
};

/** Datos por año. Para agregar un año nuevo, copia el último y cambia los valores con su fuente. */
export const taxYears: Record<number, TaxYear> = {
  2026: {
    year: 2026,
    annualTariff: [
      { lower: 1, fixed: 0, rateBp: 192 },
      { lower: 10_135_12, fixed: 194_59, rateBp: 640 },
      { lower: 86_022_12, fixed: 5_051_37, rateBp: 1088 },
      { lower: 151_176_20, fixed: 12_140_13, rateBp: 1600 },
      { lower: 175_735_67, fixed: 16_069_64, rateBp: 1792 },
      { lower: 210_403_70, fixed: 22_282_14, rateBp: 2136 },
      { lower: 424_353_98, fixed: 67_981_92, rateBp: 2352 },
      { lower: 668_840_15, fixed: 125_485_07, rateBp: 3000 },
      { lower: 1_276_925_99, fixed: 307_910_81, rateBp: 3200 },
      { lower: 1_702_567_98, fixed: 444_116_23, rateBp: 3400 },
      { lower: 5_107_703_93, fixed: 1_601_862_46, rateBp: 3500 },
    ],
    umaDaily: 117_31,
    umaAnnual: 42_794_64,
    mustFileAbove: 400_000_00,
    tuitionCaps,
  },
};

/** Datos del año, o undefined si todavía no se capturan. */
export function taxYear(year: number): TaxYear | undefined {
  return taxYears[year];
}

/** Ejercicio que conviene mostrar: hasta abril, el del año pasado (temporada de declaración); después, el actual. */
export function defaultTaxYear(today: string): number {
  const y = Number(today.slice(0, 4));
  return Number(today.slice(5, 7)) <= 4 ? y - 1 : y;
}
