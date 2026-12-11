import type { Account, AccountType } from '../repos/accounts';
import { formatMoney } from '../money/money';

/**
 * Cómo se muestran las cuentas: icono por tipo y saldo en palabras.
 */

/** Icono de cada tipo de cuenta. Siempre va acompañado de texto. */
export const accountIcon: Record<AccountType, string> = {
  cash: '💵',
  debit: '🏦',
  credit: '💳',
  investment: '📈',
  loan: '📄',
};

/** Saldo en palabras. En tarjetas de crédito se habla de lo que se debe, no de un número negativo. */
export function describeBalance(a: Pick<Account, 'type' | 'balance'>): { text: string; className: string } {
  if (a.type === 'credit' || a.type === 'loan') {
    if (a.balance < 0) return { text: `Debes ${formatMoney(-a.balance)}`, className: 'font-semibold text-red-900' };
    if (a.balance > 0) return { text: `Tienes a favor ${formatMoney(a.balance)}`, className: 'text-stone-800' };
    return { text: 'No debes nada', className: 'text-stone-800' };
  }
  if (a.balance < 0) return { text: `⚠️ Saldo en contra: ${formatMoney(-a.balance)}`, className: 'font-semibold text-red-900' };
  return { text: `Tienes ${formatMoney(a.balance)}`, className: 'text-stone-800' };
}
