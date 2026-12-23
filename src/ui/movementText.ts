/**
 * Cómo se acomodan y se describen los movimientos en la pantalla "Mis movimientos": qué tipo es cada uno,
 * los filtros, la búsqueda y el agrupado por día ("Hoy", "Ayer", "Jueves 10 de diciembre").
 */
import { longDate } from '../bills/reminders';
import { showMoney } from './privacy';
import type { Movement } from '../repos/transactions';

/** Qué fue el movimiento: un gasto, algo que te llegó o dinero que pasaste entre tus cuentas. */
export type MovementKind = 'expense' | 'income' | 'transfer';

/** Qué movimientos se quieren ver: todos o solo un tipo. */
export type MovementFilter = 'all' | MovementKind;

/** Tipo de un movimiento. Una devolución (importe positivo con categoría) cuenta como algo que te llegó. */
export function movementKind(m: Pick<Movement, 'amount' | 'transferId'>): MovementKind {
  if (m.transferId) return 'transfer';
  return m.amount < 0 ? 'expense' : 'income';
}

/**
 * Deja una sola línea por transferencia. En la base de datos una transferencia son dos mitades (sale de una
 * cuenta y llega a otra); mostrar las dos parecía un movimiento repetido. Se queda la mitad que sale, y la que
 * llega solo si su pareja no está en la lista.
 */
export function oneLinePerTransfer(moves: Movement[]): Movement[] {
  const outgoing = new Set(moves.filter((m) => m.transferId && m.amount < 0).map((m) => m.transferId));
  return moves.filter((m) => !(m.transferId && m.amount > 0 && outgoing.has(m.transferId)));
}

/** Quita acentos y mayúsculas para que "cafe" encuentre "Café". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Aplica el filtro de tipo, la categoría elegida (`categoryId`, o null para todas), la cuenta (`accountId`, o null
 * para todas; una transferencia cuenta en sus dos cuentas) y la búsqueda (busca en el lugar, la nota, la categoría,
 * la cuenta y la etiqueta, sin importar acentos ni mayúsculas).
 */
export function filterMovements(
  moves: Movement[],
  filter: MovementFilter,
  categoryId: string | null,
  search: string,
  accountId: string | null = null,
): Movement[] {
  const words = plain(search).split(/\s+/).filter(Boolean);
  return moves.filter((m) => {
    if (filter !== 'all' && movementKind(m) !== filter) return false;
    if (categoryId && m.categoryId !== categoryId) return false;
    if (accountId && m.accountId !== accountId && m.transferAccountId !== accountId) return false;
    if (!words.length) return true;
    const haystack = plain([m.payee, m.note, m.categoryName, m.accountName, m.tag, m.transferAccount].filter(Boolean).join(' '));
    return words.every((w) => haystack.includes(w));
  });
}

/** Un día de la lista: su título, lo que gastaste ese día y sus movimientos. */
export interface MovementDay {
  /** 'YYYY-MM-DD'. */
  date: string;
  /** "Hoy", "Ayer" o "Jueves 10 de diciembre". */
  label: string;
  /** Lo gastado ese día, en centavos y en positivo (sin contar lo que llegó ni las transferencias). */
  spent: number;
  moves: Movement[];
}

const weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** El día anterior a `iso` ('YYYY-MM-DD'), en el mismo formato. */
export function dayBefore(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Título de un día ('YYYY-MM-DD') visto desde `today` ('YYYY-MM-DD'): "Hoy", "Ayer" o "Jueves 10 de diciembre". */
export function dayLabel(date: string, today: string): string {
  if (date === today) return 'Hoy';
  if (date === dayBefore(today)) return 'Ayer';
  // Al mediodía para que el cambio de horario no mueva el día.
  const weekday = weekdays[new Date(`${date}T12:00:00`).getDay()];
  // De otro año se dice cuál: al buscar en todos los meses se juntan varios diciembres.
  const year = date.slice(0, 4) === today.slice(0, 4) ? '' : ` de ${date.slice(0, 4)}`;
  return `${weekday} ${longDate(date)}${year}`;
}

/** Agrupa movimientos (ya ordenados del más reciente al más viejo) por día, conservando ese orden. */
export function groupByDay(moves: Movement[], today: string): MovementDay[] {
  const days: MovementDay[] = [];
  for (const m of moves) {
    let day = days.at(-1);
    if (!day || day.date !== m.date) {
      day = { date: m.date, label: dayLabel(m.date, today), spent: 0, moves: [] };
      days.push(day);
    }
    day.moves.push(m);
    if (movementKind(m) === 'expense') day.spent -= m.amount;
  }
  return days;
}

/** Título de la línea: el lugar o la categoría; en transferencias, de qué cuenta a cuál. */
export function movementTitle(m: Movement): string {
  if (m.transferId) {
    const other = m.transferAccount ?? 'otra cuenta';
    return m.amount < 0 ? `De ${m.accountName} a ${other}` : `De ${other} a ${m.accountName}`;
  }
  return m.payee ?? m.categoryName ?? (m.amount < 0 ? 'Gasto sin categoría' : 'Te llegó dinero');
}

/** Segunda línea: la categoría (si el título es el lugar) y la cuenta. En transferencias no hace falta. */
export function movementSubtitle(m: Movement): string {
  if (m.transferId) return 'Pasaste dinero entre tus cuentas';
  const parts = [m.payee && m.categoryName ? m.categoryName : null, m.accountName].filter(Boolean);
  return parts.join(' · ');
}

/** El importe con signo en palabras visibles: "− $120.00" si salió, "+ $500.00" si llegó; sin signo si es transferencia. */
export function movementAmount(m: Movement): string {
  const money = showMoney(Math.abs(m.amount));
  if (m.transferId) return money;
  return m.amount < 0 ? `− ${money}` : `+ ${money}`;
}

/** Frase con el total de lo que se ve en la lista, por ejemplo "12 gastos: $3,450.00". */
export function listTotalText(moves: Movement[], filter: MovementFilter): string {
  const n = moves.length;
  if (n === 0) return '';
  const sum = (kind: MovementKind) => moves.filter((m) => movementKind(m) === kind).reduce((s, m) => s + Math.abs(m.amount), 0);
  const count = (kind: MovementKind) => moves.filter((m) => movementKind(m) === kind).length;
  if (filter === 'expense') return `${n} ${n === 1 ? 'gasto' : 'gastos'}: ${showMoney(sum('expense'))}`;
  if (filter === 'income') return `${n} ${n === 1 ? 'ingreso' : 'ingresos'}: ${showMoney(sum('income'))}`;
  if (filter === 'transfer') return `${n} ${n === 1 ? 'paso' : 'pasos'} entre cuentas: ${showMoney(sum('transfer'))}`;
  const parts = [`${n} ${n === 1 ? 'movimiento' : 'movimientos'}`];
  if (count('expense')) parts.push(`gastaste ${showMoney(sum('expense'))}`);
  if (count('income')) parts.push(`te llegó ${showMoney(sum('income'))}`);
  return parts.join(' · ');
}
