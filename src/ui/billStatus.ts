import type { DueStatus } from '../bills/dates';
import { longDate } from '../bills/reminders';

/**
 * Cómo se muestra el estado de un recibo (vencido, vence hoy, pronto…).
 */

/** Estado del recibo en palabras (nunca solo con color) y su estilo. */
export function describeDue(status: DueStatus, days: number, nextDue: string): { text: string; className: string; icon: string } {
  switch (status) {
    case 'overdue':
      return {
        text: `Vencido hace ${-days} ${-days === 1 ? 'día' : 'días'} (${longDate(nextDue)})`,
        className: 'bg-red-50 text-red-900 ring-red-700',
        icon: '⚠️',
      };
    case 'today':
      return { text: 'Vence hoy', className: 'bg-amber-50 text-amber-950 ring-amber-700', icon: '⏰' };
    case 'soon':
      return {
        text: `Vence en ${days} ${days === 1 ? 'día' : 'días'} (${longDate(nextDue)})`,
        className: 'bg-amber-50 text-amber-950 ring-amber-700',
        icon: '⏰',
      };
    default:
      return { text: `Vence el ${longDate(nextDue)}`, className: 'bg-surface text-stone-800 ring-stone-300', icon: '📌' };
  }
}
