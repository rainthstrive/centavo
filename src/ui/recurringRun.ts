import type { Db } from '../db/types';
import { runDueRecurring, type AutoRun } from '../repos/recurring';
import { formatMoney } from '../money/money';
import { longDate } from '../bills/reminders';

/**
 * Anotar los pagos e ingresos fijos que ya tocaron y armar el aviso de Inicio.
 */

/** Cola de ejecuciones: si Inicio pide registrar dos veces seguidas, la segunda espera a la primera. */
let chain: Promise<unknown> = Promise.resolve();

/** Registra lo que ya tocó. Una ejecución a la vez, para no duplicar si Inicio se monta dos veces. */
export function runRecurringNow(db: Db, today: string): Promise<AutoRun[]> {
  const run = chain.then(() => runDueRecurring(db, today));
  chain = run.catch(() => undefined);
  return run;
}

/** "Anotamos solos: Nómina +$9,000.00 (15 de diciembre) y Renta −$7,500.00 (1 de diciembre)." */
export function autoRunMessage(runs: AutoRun[]): string {
  const parts = runs.map((r) => `${r.name} ${r.kind === 'income' ? '+' : '−'}${formatMoney(r.amount)} (${longDate(r.date)})`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0];
  return `Anotamos solos tus fijos: ${list}.`;
}
