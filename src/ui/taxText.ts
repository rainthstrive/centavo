import type { DeductionKind } from '../tax/calc';
import type { TuitionLevel } from '../tax/tables';
import { useSearchParams } from 'react-router';
import { defaultTaxYear, taxYear } from '../tax/tables';
import type { Db } from '../db/types';
import { getTaxYear, listDeductions } from '../repos/taxes';
import { estimateAnnual } from '../tax/calc';
import { today } from './useMonth';

/**
 * Nombres, iconos y ayudas de las deducciones personales, y la frase corta de impuestos que se ve en Más.
 */

/** Cada tipo de deducción con el texto que ve la persona y una ayuda de qué cuenta y qué pedir. */
export const deductionKinds: { kind: DeductionKind; icon: string; label: string; hint: string }[] = [
  { kind: 'medical', icon: '🩺', label: 'Doctor, dentista, psicólogo, nutriólogo u hospital', hint: 'Pide factura con tu RFC. Solo cuenta si pagaste con tarjeta o transferencia, no en efectivo. También cuentan lentes graduados y análisis.' },
  { kind: 'insurance', icon: '🛡️', label: 'Seguro de gastos médicos', hint: 'La prima que pagaste en el año. Pide la factura a la aseguradora.' },
  { kind: 'tuition', icon: '🎒', label: 'Colegiaturas', hint: 'De preescolar a bachillerato, en escuelas con validez oficial. Hay un tope por alumno.' },
  { kind: 'retirement', icon: '🏦', label: 'PPR o ahorro voluntario para el retiro', hint: 'Lo que aportaste a tu Plan Personal de Retiro o como aportación voluntaria deducible a tu Afore. Tiene su propio tope.' },
  { kind: 'mortgage', icon: '🏠', label: 'Intereses del crédito de tu casa', hint: 'Solo los intereses reales. Vienen en la constancia anual que te da tu banco o Infonavit.' },
  { kind: 'funeral', icon: '🕊️', label: 'Gastos funerarios', hint: 'De tu familia directa. Pide factura con tu RFC.' },
  { kind: 'donation', icon: '🤝', label: 'Donativos', hint: 'Solo a organizaciones autorizadas por el SAT, con factura.' },
  { kind: 'schoolTransport', icon: '🚌', label: 'Transporte escolar obligatorio', hint: 'Solo si la escuela lo exige a todos los alumnos. Pide factura.' },
];

/** Datos de un tipo de deducción. */
export const kindInfo = (k: DeductionKind) => deductionKinds.find((d) => d.kind === k)!;

/** Niveles escolares en palabras. */
export const tuitionLevels: { level: TuitionLevel; label: string }[] = [
  { level: 'preescolar', label: 'Preescolar' },
  { level: 'primaria', label: 'Primaria' },
  { level: 'secundaria', label: 'Secundaria' },
  { level: 'tecnico', label: 'Profesional técnico' },
  { level: 'bachillerato', label: 'Bachillerato o prepa' },
];

/** Ejercicio elegido en la dirección (?anio=2026) o el que corresponde a hoy. */
export function useTaxYear(): number {
  const [params] = useSearchParams();
  const y = Number(params.get('anio'));
  return Number.isInteger(y) && y > 2000 ? y : defaultTaxYear(today());
}

/**
 * Línea corta bajo «Mis impuestos» en Más (solo con la herramienta encendida): saldo a favor estimado,
 * devolución pendiente o temporada de declaración.
 */
export async function taxHomeDetail(db: Db, todayIso: string): Promise<string | undefined> {
  const year = defaultTaxYear(todayIso);
  const tables = taxYear(year);
  const record = await getTaxYear(db, year);
  if (record.refundStatus === 'waiting') return 'Esperando tu devolución';
  if (!tables || record.taxable === 0 || record.filedDate) return undefined;
  const r = estimateAnnual(record, await listDeductions(db, year), tables);
  if (r.balance > 0) return `Te saldrían a favor unos ${new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(r.balance / 100)}`;
  return undefined;
}
