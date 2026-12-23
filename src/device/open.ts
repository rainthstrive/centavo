import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { centavo, hasCentavoPlugin } from './centavo';

/**
 * Abrir la app directo en una pantalla: desde el atajo del ícono o al tocar el recordatorio diario.
 */

/** Pantallas que se pueden pedir desde afuera. Otra app podría mandar cualquier cosa, así que solo se aceptan estas. */
const ALLOWED = ['gasto'];

/** La dirección (`#/gasto`) de una pantalla pedida desde afuera, o null si no se permite. */
export function outsideRoute(to: unknown): string | null {
  return typeof to === 'string' && ALLOWED.includes(to) ? `#/${to}` : null;
}

/** Va a la pantalla pedida, si se permite. Con la app bloqueada queda lista detrás del bloqueo. */
function open(to: unknown): void {
  const hash = outsideRoute(to);
  if (hash) window.location.hash = hash;
}

/** Empieza a escuchar el atajo y los avisos. Se llama una vez, al arrancar. */
export function listenForOpens(): void {
  if (hasCentavoPlugin()) void centavo.addListener('open', (e) => open(e.to));
  if (Capacitor.getPlatform() !== 'web') {
    void LocalNotifications.addListener('localNotificationActionPerformed', (e) => open((e.notification.extra as { open?: unknown } | undefined)?.open));
  }
}
