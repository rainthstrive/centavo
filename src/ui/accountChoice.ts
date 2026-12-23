import type { Account, AccountType } from '../repos/accounts';
import { accountIcon } from './accountText';
import { investmentKinds } from './investmentText';

/**
 * En qué orden y en qué grupos se ofrecen las cuentas al elegir una (`AccountPicker.tsx`): primero las que más usas
 * para eso, y todas las demás juntas por tipo, para no recorrer una lista larga.
 */

/** Con esta cantidad de cuentas o menos se ven todas de una vez, sin «Ver todas». */
export const SHOW_ALL_UP_TO = 6;
/** Cuántas cuentas se ofrecen de entrada cuando hay más de `SHOW_ALL_UP_TO`. */
export const QUICK_COUNT = 4;

/** Los grupos de «Ver todas», en el orden en que se muestran. */
const groups: { title: string; types: AccountType[] }[] = [
  { title: 'Efectivo y banco', types: ['cash', 'debit'] },
  { title: 'Tarjetas de crédito', types: ['credit'] },
  { title: 'Inversiones', types: ['investment'] },
  { title: 'Préstamos', types: ['loan'] },
];

const groupOf = (a: Pick<Account, 'type'>) => groups.findIndex((g) => g.types.includes(a.type));

/** El dibujo de una cuenta; en las inversiones, el de su clase (CETES, fondo…). */
export function iconFor(a: Pick<Account, 'type' | 'investmentKind'>): string {
  return a.type === 'investment' && a.investmentKind ? investmentKinds[a.investmentKind].icon : accountIcon[a.type];
}

/**
 * Las cuentas de la más a la menos usada, según `usage` (id de la cuenta → cuántas veces). Si empatan, van primero
 * efectivo y banco, luego tarjetas, inversiones y préstamos, y al final como se agregaron.
 */
export function byUsage(accounts: Account[], usage: ReadonlyMap<string, number>): Account[] {
  return [...accounts].sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) || groupOf(a) - groupOf(b));
}

/**
 * Las cuentas que se ofrecen de entrada, tomadas de una lista ya ordenada con `byUsage`. La elegida siempre sale.
 * `taken` es la del otro lado al pasar dinero: cede su lugar, porque casi nunca es la que se busca.
 */
export function quickAccounts(sorted: Account[], selected: string | null, taken: string | null = null): Account[] {
  if (sorted.length <= SHOW_ALL_UP_TO) return sorted;
  const free = sorted.filter((a) => a.id !== taken);
  const quick = free.slice(0, QUICK_COUNT);
  const chosen = free.find((a) => a.id === selected);
  if (chosen && !quick.includes(chosen)) quick[QUICK_COUNT - 1] = chosen;
  return quick;
}

/** Todas las cuentas repartidas por tipo, sin grupos vacíos. Dentro de cada uno se respeta el orden recibido. */
export function groupAccounts(sorted: Account[]): { title: string; accounts: Account[] }[] {
  return groups
    .map((g) => ({ title: g.title, accounts: sorted.filter((a) => g.types.includes(a.type)) }))
    .filter((g) => g.accounts.length > 0);
}

/** Las dos cuentas al pasar dinero; null si falta elegirla. */
export interface TransferSides {
  from: string | null;
  to: string | null;
}

/**
 * Elige la cuenta de un lado (`from`, de dónde sale; `to`, a dónde llega). Si ya estaba del otro lado, se intercambian,
 * para que nunca quede la misma en los dos. Con solo dos cuentas, la otra se elige sola.
 */
export function pickSide(sides: TransferSides, side: keyof TransferSides, id: string, accounts: Pick<Account, 'id'>[]): TransferSides {
  const other = side === 'from' ? 'to' : 'from';
  let opposite = sides[other] === id ? sides[side] : sides[other];
  if (opposite === id) opposite = null;
  if (!opposite && accounts.length === 2) opposite = accounts.find((a) => a.id !== id)?.id ?? null;
  return side === 'from' ? { from: id, to: opposite } : { from: opposite, to: id };
}
