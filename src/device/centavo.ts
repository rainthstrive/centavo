import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/**
 * Lo que Centavo le pide directamente a Android (`CentavoPlugin.java`): la huella o el PIN del teléfono, no salir en la
 * vista de apps recientes y el atajo del ícono. En iPhone y en el navegador no existe, y esas opciones no se muestran.
 */
export interface CentavoPlugin {
  /** Si el teléfono tiene PIN, patrón, contraseña o huella. Sin eso no hay con qué bloquear. */
  hasScreenLock(): Promise<{ value: boolean }>;
  /** Muestra la ventana del sistema que pide huella, cara o PIN. `ok` es false si la persona la cerró. */
  unlock(options: { title: string }): Promise<{ ok: boolean }>;
  /** Con `on`, la vista de apps recientes no muestra la pantalla de Centavo (Android 13 o más nuevo). */
  hideInRecents(options: { on: boolean }): Promise<void>;
  /** Se abrió la app desde un atajo; `to` es la pantalla pedida. Si llega antes de escuchar, se guarda. */
  addListener(event: 'open', listener: (e: { to: string }) => void): Promise<PluginListenerHandle>;
}

export const centavo = registerPlugin<CentavoPlugin>('Centavo');

/** Si este equipo tiene lo de arriba (solo Android). */
export const hasCentavoPlugin = () => Capacitor.isPluginAvailable('Centavo');
