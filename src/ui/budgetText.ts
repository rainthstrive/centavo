import type { BudgetLine } from '../repos/budgets';
import { formatMoney } from '../money/money';

/**
 * Frases sobre límites de gasto y nombres de meses.
 */

/** Cómo va una categoría contra su límite, en palabras y con estilo (nunca solo color). */
export function describeBudget(l: BudgetLine): { text: string; bar: string; textClass: string } | null {
  if (l.limit === null || l.remaining === null || l.ratio === null) return null;
  const pct = Math.round(l.ratio * 100);
  switch (l.level) {
    case 'over':
      return {
        text: `⚠️ Te pasaste por ${formatMoney(-l.remaining)} de tu límite de ${formatMoney(l.limit)}`,
        bar: 'bg-red-700',
        textClass: 'font-bold text-red-900',
      };
    case 'warning':
      return {
        text: `⏰ Vas en ${pct} % de tu límite. Te quedan ${formatMoney(l.remaining)} de ${formatMoney(l.limit)}`,
        bar: 'bg-amber-600',
        textClass: 'font-semibold text-amber-950',
      };
    default:
      return {
        text: `Te quedan ${formatMoney(l.remaining)} de ${formatMoney(l.limit)}`,
        bar: 'bg-emerald-700',
        textClass: 'text-stone-800',
      };
  }
}

/** Aviso corto tras registrar un gasto, o null si no hace falta avisar. */
export function budgetAlert(l: BudgetLine | undefined): string | null {
  if (!l || l.limit === null || l.remaining === null || l.ratio === null) return null;
  if (l.level === 'over') return `Ojo: te pasaste por ${formatMoney(-l.remaining)} de tu límite de ${l.name}.`;
  if (l.level === 'warning') return `Vas en ${Math.round(l.ratio * 100)} % de tu límite de ${l.name}.`;
  return null;
}

/** Nombres de los meses con mayúscula inicial, para títulos. */
const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** '2026-12' → 'Diciembre 2026'. */
export function monthLabel(month: string): string {
  return `${monthNames.at(Number(month.slice(5, 7)) - 1)} ${month.slice(0, 4)}`;
}

/** 'Dic 26' para listas compactas. */
export function shortMonthLabel(month: string): string {
  return `${monthNames.at(Number(month.slice(5, 7)) - 1)!.slice(0, 3)} ${month.slice(2, 4)}`;
}
