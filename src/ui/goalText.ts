import { longDate } from '../bills/reminders';
import { formatMoney } from '../money/money';
import type { GoalOverview } from '../repos/goals';
import { monthLabel } from './budgetText';

/**
 * Frases sobre metas de ahorro.
 */

/** '2027-03-15' → '15 de marzo de 2027'. */
export function fullDate(iso: string): string {
  return `${longDate(iso)} de ${iso.slice(0, 4)}`;
}

/** Qué tiene que hacer la persona para llegar a su meta, en una frase. */
export function goalAdvice(g: GoalOverview): { text: string; tone: 'good' | 'warn' | 'info' } {
  const p = g.plan;
  if (p.reached) return { text: '🎉 ¡Lo lograste! Ya juntaste lo de tu meta.', tone: 'good' };
  if (p.late) return { text: `⚠️ La fecha ya pasó y te faltan ${formatMoney(p.remaining)}. Puedes poner una fecha nueva.`, tone: 'warn' };
  if (p.perMonth !== null && g.targetDate) {
    return {
      text: `Para llegar al ${fullDate(g.targetDate)}, aparta ${formatMoney(p.perFortnight!)} por quincena (${formatMoney(p.perMonth)} al mes).`,
      tone: 'info',
    };
  }
  if (g.estimated) return { text: `A tu ritmo de los últimos meses llegarías en ${monthLabel(g.estimated.slice(0, 7)).toLowerCase()}.`, tone: 'info' };
  return { text: 'Aparta dinero para ver cuándo llegarías.', tone: 'info' };
}

/** Colores de la tarjeta de consejo según el tono: verde (logrado), ámbar (atención) o neutro. */
export const toneClass = {
  good: 'bg-emerald-50 text-emerald-950 ring-emerald-700',
  warn: 'bg-amber-50 text-amber-950 ring-amber-700',
  info: 'bg-surface text-stone-800 ring-stone-300',
} as const;
