import { APP_LOCK_KEY } from '../backup/backup';
import type { Db } from '../db/types';
import { centavo, hasCentavoPlugin } from '../device/centavo';
import { t } from '../i18n';
import { getSetting, setSetting } from '../repos/settings';

/**
 * Pedir huella, cara o PIN para entrar a Centavo. Se usa el bloqueo que ya tiene el teléfono, así no hay otro PIN que
 * olvidar. Empieza apagado. `LockGate.tsx` es la pantalla que tapa la app mientras está bloqueada.
 */

/** Cuánto tiempo (ms) se puede salir de la app sin que vuelva a pedirlo: alcanza para copiar un dato o guardar un respaldo. */
export const LOCK_AFTER = 60_000;

/** Si está encendido, para consultarlo sin leer la base al volver a la app. */
let on = false;
/** Si el bloqueo está encendido. */
export const lockIsOn = () => on;

/** Si hay que volver a pedir la huella: `leftAt` y `now` en milisegundos. Un reloj movido hacia atrás también bloquea. */
export function shouldLock(leftAt: number | null, now: number): boolean {
  return on && leftAt !== null && Math.abs(now - leftAt) >= LOCK_AFTER;
}

/** Lee el ajuste al abrir la app. En un equipo que no puede pedir huella siempre está apagado. */
export async function loadAppLock(db: Db): Promise<boolean> {
  apply(hasCentavoPlugin() && (await getSetting(db, APP_LOCK_KEY)) === '1');
  return on;
}

/** Aplica el ajuste, también a la vista de apps recientes. */
function apply(value: boolean): void {
  on = value;
  if (hasCentavoPlugin()) void centavo.hideInRecents({ on: value }).catch((err) => console.error(err));
}

/**
 * Pide la huella o el PIN. 'noLock' es que el teléfono ya no tiene bloqueo de pantalla: no hay con qué preguntar, y
 * quien lo quitó ya conocía el PIN, así que dejar fuera a la dueña de sus datos sería peor.
 */
export async function askUnlock(): Promise<'ok' | 'cancelled' | 'noLock'> {
  if (!(await centavo.hasScreenLock()).value) return 'noLock';
  return (await centavo.unlock({ title: t('lock.prompt') })).ok ? 'ok' : 'cancelled';
}

/** Enciende o apaga el bloqueo, pidiendo antes la huella o el PIN. Devuelve qué pasó; solo con 'ok' cambió. */
export async function setAppLock(db: Db, value: boolean): Promise<'ok' | 'cancelled' | 'noLock'> {
  const answer = await askUnlock();
  // Sin bloqueo en el teléfono no se puede encender, pero sí apagar.
  if (answer === 'cancelled' || (answer === 'noLock' && value)) return answer;
  await setSetting(db, APP_LOCK_KEY, value ? '1' : '0');
  apply(value);
  return 'ok';
}
