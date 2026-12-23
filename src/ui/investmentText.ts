import type { InvestmentKind } from '../repos/accounts';
import type { Investment } from '../repos/investments';
import { type Cents } from '../money/money';
import { showMoney } from './privacy';
import { fullDate } from './goalText';
import { describeBalance } from './accountText';

/**
 * Cómo se muestran las inversiones: nombre e icono de cada clase, ganancia en palabras y porcentaje.
 */

/** Nombre, icono y una pista corta de cada clase de inversión. */
export const investmentKinds: Record<InvestmentKind, { icon: string; label: string; hint: string }> = {
  cetes: { icon: '🏛️', label: 'CETES', hint: 'Bonos del gobierno, por ejemplo en Cetesdirecto' },
  fondo: { icon: '🧺', label: 'Fondo de inversión', hint: 'Del banco o de una operadora de fondos' },
  acciones: { icon: '📈', label: 'Acciones o ETF', hint: 'En una casa de bolsa' },
  ppr: { icon: '🧓', label: 'Plan Personal de Retiro (PPR)', hint: 'Ahorro para el retiro que puedes deducir' },
  afore: { icon: '🪙', label: 'Afore', hint: 'Tu cuenta para el retiro del IMSS o del ISSSTE' },
  otra: { icon: '💼', label: 'Otra inversión', hint: 'Pagarés, cajas de ahorro, etc.' },
};

/** Puntos base a porcentaje con un decimal y signo: 250 → '+2.5 %', -125 → '−1.3 %'. */
export function pctText(bp: number): string {
  const n = Math.abs(bp) / 100;
  const s = n.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${bp > 0 ? '+' : bp < 0 ? '−' : ''}${s} %`;
}

/** Ganancia en palabras, con su color: "Has ganado $250 (+2.5 %)". */
export function gainText(i: Pick<Investment, 'gain' | 'gainBp'>): { text: string; className: string } {
  const pct = i.gainBp === null ? '' : ` (${pctText(i.gainBp)})`;
  if (i.gain > 0) return { text: `Has ganado ${showMoney(i.gain)}${pct}`, className: 'font-semibold text-emerald-900' };
  if (i.gain < 0) return { text: `Va perdiendo ${showMoney(-i.gain)}${pct}`, className: 'font-semibold text-red-900' };
  return { text: 'Ni gana ni pierde', className: 'text-stone-800' };
}

/** Lo aportado en palabras. Si ya sacaste más de lo que pusiste, se dice así en vez de un número negativo. */
export function contributedText(contributed: Cents): string {
  return describeBalance({ type: 'investment', balance: contributed }).text;
}

/** Cuándo se anotó el valor por última vez, o una invitación a anotarlo. */
export function valuedText(valuedOn: string | null): string {
  return valuedOn ? `Valor anotado el ${fullDate(valuedOn)}` : 'Aún no anotas cuánto vale; por ahora vale lo que pusiste';
}

/** Rendimiento al año en palabras, o null si aún no se puede decir. */
export function annualText(annualBp: number | null): string | null {
  if (annualBp === null) return null;
  const pct = (Math.abs(annualBp) / 100).toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return annualBp >= 0 ? `Rinde cerca de ${pct} % al año` : `Pierde cerca de ${pct} % al año`;
}

/** Cuándo y cómo se puede sacar el dinero de cada clase de inversión, en una frase. */
export const liquidityText: Record<InvestmentKind, string> = {
  cetes: 'Se puede sacar; cada CETE se paga al vencer su plazo.',
  fondo: 'Se puede sacar, normalmente en pocos días.',
  acciones: 'Se puede vender cuando quieras, pero su valor sube y baja.',
  ppr: 'Es para tu retiro: si lo sacas antes de los 65 años, pagas impuestos sobre lo que sacas.',
  afore: 'Es para tu retiro. Lo que metes por tu cuenta se puede retirar según las reglas de tu Afore.',
  otra: 'Revisa en tu contrato cuándo lo puedes sacar.',
};

/** En la Afore, lo que la persona metió por su cuenta (con "Pasar dinero"). */
export function aforeVoluntaryText(contributed: Cents): string {
  return contributed > 0 ? `Has metido por tu cuenta ${showMoney(contributed)}` : 'Aún no anotas aportaciones voluntarias';
}
