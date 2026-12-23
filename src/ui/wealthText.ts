import { type Cents } from '../money/money';
import { showMoney } from './privacy';
import { monthLabel } from './budgetText';

/**
 * Frases del patrimonio neto (Lo que tengo y lo que debo).
 */

/** Cuánto subió o bajó desde el cierre del mes pasado, con su color; null si no hay mes pasado. */
export function changeText(change: Cents | null, prevMonth: string | null): { text: string; className: string } | null {
  if (change === null || !prevMonth) return null;
  const since = `Desde el cierre de ${monthLabel(prevMonth).split(' ')[0]!.toLowerCase()}`;
  if (change > 0) return { text: `${since} subió ${showMoney(change)}`, className: 'font-semibold text-emerald-900' };
  if (change < 0) return { text: `${since} bajó ${showMoney(-change)}`, className: 'font-semibold text-red-900' };
  return { text: `${since} sigue igual`, className: 'text-stone-800' };
}

/** Ancho de la barra de un mes, en porcentaje del mayor (mínimo 2 % para que se vea). */
export function barWidth(total: Cents, max: Cents): number {
  if (max <= 0 || total <= 0) return 0;
  return Math.max(2, Math.round((total / max) * 100));
}
