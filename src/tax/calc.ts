import type { Cents } from '../money/money';
import type { TaxYear, TuitionLevel } from './tables';

/**
 * Cálculo de la declaración anual de un asalariado en México (Ley del ISR).
 * Funciones puras: reciben lo de la constancia y las deducciones y devuelven el impuesto, sin base de datos.
 * Los datos que cambian cada año (tarifa, UMA, topes) están en `tables.ts`.
 */

/** Tipos de deducción personal. `retirement` es el PPR (Plan Personal de Retiro). */
export type DeductionKind =
  | 'medical'
  | 'insurance'
  | 'funeral'
  | 'mortgage'
  | 'donation'
  | 'schoolTransport'
  | 'tuition'
  | 'retirement';

/** Una deducción para el cálculo. */
export interface DeductionInput {
  kind: DeductionKind;
  amount: Cents;
  /** Gastos médicos pagados en efectivo no se pueden deducir. */
  paidCash?: boolean;
  /** Para colegiaturas: alumno y nivel (el tope es por alumno y nivel). */
  student?: string | null;
  level?: TuitionLevel | null;
}

/** Lo de la constancia de sueldos del año. `multipleEmployers` o `leftJob` obligan a declarar. */
export interface SalaryInput {
  /** Ingresos gravados por sueldos del año (vienen en la constancia de retenciones). */
  taxable: Cents;
  /** Parte exenta (aguinaldo, prima vacacional, etc.). Cuenta para el tope de deducciones. */
  exempt: Cents;
  /** ISR que ya te retuvo tu patrón. */
  withheld: Cents;
  multipleEmployers?: boolean;
  leftJob?: boolean;
}

/** Desglose del cálculo anual. `Claimed` es lo que la persona capturó y `Cap` el tope que permite la ley. */
export interface AnnualResult {
  /** Deducciones generales que sí cuentan, después del tope global. */
  general: Cents;
  generalClaimed: Cents;
  generalCap: Cents;
  retirement: Cents;
  retirementClaimed: Cents;
  retirementCap: Cents;
  tuition: Cents;
  tuitionClaimed: Cents;
  /** Gastos que no cuentan (por ejemplo, médicos en efectivo). */
  excludedCash: Cents;
  totalDeductions: Cents;
  base: Cents;
  tax: Cents;
  /** Impuesto si no hubiera deducciones, para mostrar cuánto ahorran. */
  taxWithoutDeductions: Cents;
  withheld: Cents;
  /** Positivo: saldo a favor (te regresan). Negativo: a cargo (pagas). */
  balance: Cents;
  mustFile: boolean;
}

/** Porcentaje en puntos base de un importe (1000 = 10 %), redondeado hacia abajo al centavo para no prometer de más. */
const pct = (amount: Cents, bp: number) => Math.floor((amount * bp) / 10_000);

/** ISR anual según la tarifa del art. 152 LISR. */
export function annualTax(base: Cents, t: TaxYear): Cents {
  if (base <= 0) return 0;
  let row = t.annualTariff[0]!;
  for (const r of t.annualTariff) if (base >= r.lower) row = r;
  // El excedente se cuenta desde el límite inferior del renglón.
  return row.fixed + Math.round(((base - row.lower) * row.rateBp) / 10_000);
}

/**
 * Estimación de la declaración anual de un asalariado.
 * - Tope global de deducciones personales: lo menor entre 15 % del ingreso total (con exentos) y 5 UMA anuales.
 * - PPR y aportaciones voluntarias (art. 151 V): fuera del tope global, hasta 10 % del ingreso gravado sin pasar de 5 UMA anuales.
 * - Colegiaturas: estímulo aparte, con tope por alumno y nivel.
 * - Gastos funerarios: hasta 1 UMA anual. Donativos: hasta 7 % del ingreso gravado (la ley usa el del año anterior).
 */
export function estimateAnnual(s: SalaryInput, deductions: DeductionInput[], t: TaxYear): AnnualResult {
  const total = s.taxable + s.exempt;
  let excludedCash = 0;
  let funeral = 0;
  let donation = 0;
  let otherGeneral = 0;
  let retirementClaimed = 0;
  const tuitionByStudent = new Map<string, { level: TuitionLevel; amount: Cents }>();
  let tuitionClaimed = 0;

  for (const d of deductions) {
    if (d.kind === 'medical' && d.paidCash) {
      excludedCash += d.amount;
      continue;
    }
    switch (d.kind) {
      case 'funeral':
        funeral += d.amount;
        break;
      case 'donation':
        donation += d.amount;
        break;
      case 'retirement':
        retirementClaimed += d.amount;
        break;
      case 'tuition': {
        tuitionClaimed += d.amount;
        const level = d.level ?? 'primaria';
        const key = `${(d.student ?? '').trim().toLowerCase()}|${level}`;
        const prev = tuitionByStudent.get(key);
        tuitionByStudent.set(key, { level, amount: (prev?.amount ?? 0) + d.amount });
        break;
      }
      default:
        otherGeneral += d.amount;
    }
  }

  const generalClaimed = otherGeneral + funeral + donation;
  const generalBeforeCap = otherGeneral + Math.min(funeral, t.umaAnnual) + Math.min(donation, pct(s.taxable, 700));
  const generalCap = Math.min(pct(total, 1500), 5 * t.umaAnnual);
  const general = Math.min(generalBeforeCap, generalCap);

  const retirementCap = Math.min(pct(s.taxable, 1000), 5 * t.umaAnnual);
  const retirement = Math.min(retirementClaimed, retirementCap);

  let tuition = 0;
  for (const { level, amount } of tuitionByStudent.values()) tuition += Math.min(amount, t.tuitionCaps[level]);

  const totalDeductions = general + retirement + tuition;
  const base = Math.max(0, s.taxable - totalDeductions);
  const tax = annualTax(base, t);
  const taxWithoutDeductions = annualTax(s.taxable, t);
  return {
    general,
    generalClaimed,
    generalCap,
    retirement,
    retirementClaimed,
    retirementCap,
    tuition,
    tuitionClaimed,
    excludedCash,
    totalDeductions,
    base,
    tax,
    taxWithoutDeductions,
    withheld: s.withheld,
    balance: s.withheld - tax,
    mustFile: total > t.mustFileAbove || !!s.multipleEmployers || !!s.leftJob,
  };
}

/**
 * Cuánto más se puede aportar al PPR y deducirlo este año, y cuánto impuesto ahorraría.
 * Útil antes del 31 de diciembre.
 */
export function pprRoom(s: SalaryInput, deductions: DeductionInput[], t: TaxYear): { room: Cents; saving: Cents } {
  const now = estimateAnnual(s, deductions, t);
  const room = Math.max(0, now.retirementCap - now.retirementClaimed);
  if (room === 0) return { room, saving: 0 };
  const after = estimateAnnual(s, [...deductions, { kind: 'retirement', amount: room }], t);
  return { room, saving: now.tax - after.tax };
}
