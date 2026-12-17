import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { getTools, setTool, type ToolId, type Tools } from '../repos/tools';
import { syncBillReminders } from '../bills/sync';
import { useDb } from './DbContext';
import { today } from './useMonth';

/**
 * Qué herramientas están encendidas (previsión, metas, impuestos, inversiones, Excel), compartido por todas las
 * pantallas. Al encender o apagar una en Más, Inicio, Mis cuentas y los avisos del teléfono cambian al momento.
 */

interface ToolsValue {
  /** null mientras se lee de la base. */
  tools: Tools | null;
  /** Enciende o apaga una herramienta y reprograma los avisos (por ejemplo, los de impuestos). */
  toggle: (id: ToolId, on: boolean) => Promise<void>;
  /** Vuelve a leerlas de la base, por ejemplo después de que la bienvenida las encendió. */
  reload: () => Promise<void>;
}

const ToolsContext = createContext<ToolsValue | null>(null);

/** Lee las herramientas una vez y las comparte. Va dentro de `DbProvider`. */
export function ToolsProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [tools, setTools] = useState<Tools | null>(null);

  async function reload() {
    setTools(await getTools(db));
  }

  useEffect(() => {
    void reload();
  }, [db]);

  async function toggle(id: ToolId, on: boolean) {
    await setTool(db, id, on);
    await reload();
    void syncBillReminders(db, today());
  }

  return <ToolsContext.Provider value={{ tools, toggle, reload }}>{children}</ToolsContext.Provider>;
}

/**
 * Las herramientas encendidas. Mientras cargan, todas cuentan como apagadas: es mejor que algo aparezca un
 * instante después que verlo aparecer y desaparecer.
 */
export function useTools(): Tools & { loaded: boolean; toggle: ToolsValue['toggle']; reload: ToolsValue['reload'] } {
  const value = useContext(ToolsContext);
  if (!value) throw new Error('useTools debe usarse dentro de ToolsProvider');
  const off = { forecast: false, goals: false, taxes: false, investments: false, csv: false };
  return { ...(value.tools ?? off), loaded: value.tools !== null, toggle: value.toggle, reload: value.reload };
}
