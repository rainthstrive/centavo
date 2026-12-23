import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { openCapacitorDb } from '../db/capacitor';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { syncBillReminders } from '../bills/sync';
import { runAutoBackup } from '../backup/auto';
import { today } from './useMonth';
import { useReturn } from './useReturn';
import type { Db } from '../db/types';
import { t } from '../i18n';
import { applyEffects, getEffects } from './effects';
import { applyTheme, getTheme } from './theme';
import { applyPrivacy, getHideByDefault } from './privacy';
import { applyTextSize, getTextSize } from './textSize';

/**
 * Abre la base una sola vez al arrancar y se la da a todas las pantallas.
 * Cualquier pantalla la obtiene con `const db = useDb();`.
 */

const DbContext = createContext<Db | null>(null);

/** La apertura se guarda para que, aunque React monte dos veces, la base se abra una sola vez. */
let opening: Promise<Db> | null = null;
/** Día ('YYYY-MM-DD') en que ya se hizo lo de `daily`. */
let doneOn = '';
/** Lo que toca una vez al día, al abrir la app o al volver a ella: reprogramar los avisos y la copia automática. */
async function daily(db: Db): Promise<void> {
  if (doneOn === today()) return;
  doneOn = today();
  await syncBillReminders(db, doneOn);
  await runAutoBackup(db);
}

/** Abre la base, aplica migraciones, crea los datos iniciales y reprograma avisos. Solo la primera vez. */
function openOnce(): Promise<Db> {
  opening ??= (async () => {
    const db = await openCapacitorDb();
    await migrate(db);
    await seedIfEmpty(db);
    // La letra del tamaño que la persona eligió, antes de mostrar la primera pantalla.
    applyTextSize(await getTextSize(db));
    applyEffects(await getEffects(db));
    applyTheme(await getTheme(db));
    applyPrivacy(await getHideByDefault(db));
    // Al abrir, reprogramar avisos por si cambió la fecha desde la última vez (sin pedir permiso).
    void daily(db);
    return db;
  })();
  return opening;
}

/** Muestra "Cargando…" mientras abre la base y un mensaje de error si no pudo; luego muestra la app. */
export function DbProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    openOnce().then(setDb, (err) => {
      console.error(err);
      setFailed(true);
    });
  }, []);

  // La app puede quedarse abierta varios días en segundo plano.
  useReturn(() => void (db && daily(db).catch((err) => console.error(err))));

  if (failed) return <p role="alert" className="p-6 text-xl">{t('app.error')}</p>;
  if (!db) return <p className="p-6 text-xl">{t('app.loading')}</p>;
  return <DbContext.Provider value={db}>{children}</DbContext.Provider>;
}

/** La base abierta. Solo funciona dentro de `DbProvider`. */
export function useDb(): Db {
  const db = useContext(DbContext);
  if (!db) throw new Error('useDb debe usarse dentro de DbProvider');
  return db;
}
