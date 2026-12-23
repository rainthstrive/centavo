import { longDate } from '../bills/reminders';
import type { DueStatus } from '../bills/dates';
import type { BudgetLevel } from '../repos/budgets';

/**
 * Lo que va en «Para hoy» en Inicio: solo cosas que piden hacer algo (un recibo por vencer, un límite rebasado,
 * un pago que no alcanza, el respaldo atrasado). Si no hay nada, la sección no aparece.
 * Se arma aquí y no en la pantalla para poder probarlo sin base de datos.
 */

/** Un aviso de «Para hoy»: qué pasa, en una o dos líneas, y el botón que lo resuelve. */
export interface TodayAlert {
  /** Identificador estable para React. */
  key: string;
  /** Lo principal, por ejemplo el nombre del recibo. */
  title: string;
  /** La segunda línea, por ejemplo «Vence en 3 días». */
  detail: string;
  /** A dónde lleva el botón (ruta de la app, como `/recibos/abc`). */
  to: string;
  /** Texto corto del botón: «Pagar», «Ver», «Hacer». */
  action: string;
  /** Si se puede quitar con «No, gracias» (solo sugerencias, nunca algo que vence). */
  dismissible?: boolean;
}

/** Lo mínimo de un recibo que necesita «Para hoy». `days` es negativo si ya venció. */
export interface TodayBill {
  id: string;
  name: string;
  status: DueStatus;
  days: number;
}

/** Lo mínimo de un límite de gasto. */
export interface TodayBudget {
  name: string;
  level: BudgetLevel;
}

/** Datos para armar los avisos. Fechas en 'YYYY-MM-DD'. */
export interface TodayInput {
  bills: TodayBill[];
  budgets: TodayBudget[];
  /** El primer pago que no alcanzaría este mes, según la predicción, o null. */
  shortfall: { date: string; names: string[] } | null;
  /** Fijos con calendario propio a los que ya se les acabaron las fechas. */
  outOfDates?: { id: string; name: string }[];
  /** Si toca respaldar y hace cuántos días fue el último (null = nunca). */
  backup: { due: boolean; days: number | null; auto?: 'off' | 'ok' | 'failed' };
  /** Si toca sugerir agregar banco, tarjeta o sueldo (ver `shouldSuggestSetup`). */
  suggestSetup?: boolean;
}

/** Cuántos recibos se muestran como máximo; los demás se ven en Recibos. */
const MAX_BILLS = 3;

/** Cuándo vence un recibo, dicho corto. */
function dueText(b: TodayBill): string {
  if (b.status === 'overdue') return `Venció hace ${-b.days} ${-b.days === 1 ? 'día' : 'días'}`;
  if (b.status === 'today') return 'Vence hoy';
  if (b.days === 1) return 'Vence mañana';
  return `Vence en ${b.days} días`;
}

/** Une nombres en español: «Luz», «Luz y Agua», «Luz, Agua y Gas». */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

/** Los avisos de «Para hoy», del más urgente al menos urgente. Lista vacía = no hay nada que hacer. */
export function todayAlerts(input: TodayInput): TodayAlert[] {
  const out: TodayAlert[] = [];

  // Recibos vencidos y por vencer (listBills ya los da del más urgente al menos urgente).
  const pending = input.bills.filter((b) => b.status !== 'later');
  for (const b of pending.slice(0, MAX_BILLS)) {
    out.push({ key: `bill-${b.id}`, title: b.name, detail: dueText(b), to: `/recibos/${b.id}`, action: 'Pagar' });
  }
  if (pending.length > MAX_BILLS) {
    const rest = pending.length - MAX_BILLS;
    out.push({
      key: 'bills-more',
      title: `${rest} ${rest === 1 ? 'recibo más' : 'recibos más'}`,
      detail: 'Por vencer o vencidos',
      to: '/recibos',
      action: 'Ver',
    });
  }

  if (input.shortfall) {
    out.push({
      key: 'shortfall',
      title: `Ojo: el ${longDate(input.shortfall.date)} no te alcanza`,
      detail: `Para ${joinNames(input.shortfall.names)}`,
      to: '/prevision',
      action: 'Ver',
    });
  }

  for (const r of input.outOfDates ?? []) {
    out.push({
      key: `dates-${r.id}`,
      title: `Faltan fechas de ${r.name}`,
      detail: 'Ya pasó la última. Escribe las que siguen',
      to: `/fijos/${r.id}`,
      action: 'Agregar',
    });
  }

  const over = input.budgets.filter((b) => b.level === 'over').map((b) => b.name);
  if (over.length) {
    out.push({
      key: 'budgets',
      title: over.length === 1 ? 'Te pasaste de un límite' : `Te pasaste de ${over.length} límites`,
      detail: joinNames(over),
      to: '/resumen',
      action: 'Ver',
    });
  }

  if (input.backup.auto === 'failed') {
    out.push({
      key: 'auto-backup',
      title: 'No se guardó tu copia automática',
      detail: 'Revisa qué pasó y vuelve a intentar',
      to: '/respaldo',
      action: 'Ver',
    });
  } else if (input.backup.due) {
    out.push({
      key: 'backup',
      // La copia automática vive en el teléfono: falta tener una fuera de él.
      title: input.backup.auto === 'ok' ? 'Guarda una copia fuera del teléfono' : 'Haz un respaldo',
      detail: input.backup.days === null ? 'Todavía no haces ninguno' : `El último fue hace ${input.backup.days} días`,
      to: '/respaldo',
      action: 'Hacer',
    });
  }

  if (input.suggestSetup) {
    out.push({
      key: 'setup',
      title: '¿Tienes banco, tarjeta o sueldo?',
      detail: 'Agrégalos y Centavo sabrá todo tu dinero',
      to: '/cuentas/nueva',
      action: 'Agregar',
      dismissible: true,
    });
  }

  return out;
}
