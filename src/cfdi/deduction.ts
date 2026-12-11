import type { DeductionKind } from '../tax/calc';
import type { Invoice } from './parse';

/**
 * Qué deducción personal es una factura, según su "uso del CFDI" (catálogo c_UsoCFDI del SAT), y avisos
 * sobre lo que haría que no cuente. La decisión final es de la persona; esto solo propone.
 */

/** Uso del CFDI → deducción de la app. Los que no están aquí (G03 gastos en general, etc.) no son deducciones personales. */
const USES: Record<string, { kind: DeductionKind; label: string }> = {
  D01: { kind: 'medical', label: 'Honorarios médicos, dentales y gastos hospitalarios' },
  D02: { kind: 'medical', label: 'Gastos médicos por incapacidad o discapacidad' },
  D03: { kind: 'funeral', label: 'Gastos funerales' },
  D04: { kind: 'donation', label: 'Donativos' },
  D05: { kind: 'mortgage', label: 'Intereses reales de crédito hipotecario' },
  D06: { kind: 'retirement', label: 'Aportaciones voluntarias al SAR' },
  D07: { kind: 'insurance', label: 'Primas de seguros de gastos médicos' },
  D08: { kind: 'schoolTransport', label: 'Transporte escolar obligatorio' },
  D10: { kind: 'tuition', label: 'Colegiaturas' },
};

/** La deducción que corresponde al uso del CFDI, o null si no es una deducción personal. */
export function deductionFor(use: string | null): { kind: DeductionKind; label: string } | null {
  return (use && USES[use]) || null;
}

/** Formas de pago en palabras (las más comunes). */
const FORMS: Record<string, string> = {
  '01': 'Efectivo',
  '02': 'Cheque',
  '03': 'Transferencia',
  '04': 'Tarjeta de crédito',
  '28': 'Tarjeta de débito',
  '99': 'Por definir',
};

/** Forma de pago en palabras, o la clave si no es común. */
export const paymentFormText = (form: string | null) => (form ? FORMS[form] ?? `Clave ${form}` : 'No dice');

/** ¿Se pagó en efectivo? Los gastos médicos pagados así no se pueden deducir. */
export const paidCash = (i: Pick<Invoice, 'paymentForm'>) => i.paymentForm === '01';

/** Avisos para la persona antes de anotar la factura como deducción. */
export function invoiceWarnings(i: Invoice): string[] {
  const out: string[] = [];
  const d = deductionFor(i.receiver.use);
  if (!d) out.push(`El uso de esta factura (${i.receiver.use ?? 'sin uso'}) no es de deducción personal; se puede anotar solo como gasto.`);
  if (d?.kind === 'medical' && paidCash(i)) out.push('Se pagó en efectivo: los gastos médicos pagados así no se pueden deducir.');
  if (i.paymentMethod === 'PPD') out.push('Se paga en parcialidades o después: para deducirla también necesitas el comprobante de pago.');
  return out;
}
