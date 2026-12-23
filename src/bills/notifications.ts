import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Reminder } from './reminders';

/**
 * Reemplaza los avisos programados por los de `reminders`. Son notificaciones locales del teléfono:
 * llegan aunque la app esté cerrada y no necesitan servidor. En el navegador no hace nada.
 */
export async function scheduleReminders(reminders: Reminder[], askPermission: boolean): Promise<'ok' | 'denied' | 'unsupported'> {
  if (Capacitor.getPlatform() === 'web') return 'unsupported';
  let perm = await LocalNotifications.checkPermissions();
  if (perm.display !== 'granted' && askPermission) perm = await LocalNotifications.requestPermissions();
  if (perm.display !== 'granted') return 'denied';

  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
  }
  if (!reminders.length) return 'ok';
  await LocalNotifications.schedule({
    notifications: reminders.map((r) => {
      const [y, m, d] = r.date.split('-').map(Number);
      const [hour, minute] = (r.time ?? '10:00').split(':').map(Number);
      return {
        id: r.id,
        title: r.title,
        body: r.body,
        schedule: { at: new Date(y!, m! - 1, d!, hour!, minute!, 0), allowWhileIdle: true },
        // Un aviso exacto al minuto necesita un permiso especial: desde Android 14, sin él, el plugin abre los ajustes del
        // teléfono cada vez que se programa. Aquí no importa si llega unos minutos después.
        isExactNotification: false,
        extra: r.open ? { open: r.open } : undefined,
      };
    }),
  });
  return 'ok';
}
