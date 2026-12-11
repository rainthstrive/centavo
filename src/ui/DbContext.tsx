import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { openCapacitorDb } from '../db/capacitor';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { syncBillReminders } from '../bills/sync';
import { today } from './useMonth';
import type { Db } from '../db/types';
import { t } from '../i18n';

const DbContext = createContext<Db | null>(null);

let opening: Promise<Db> | null = null;
function openOnce(): Promise<Db> {
  opening ??= (async () => {
    const db = await openCapacitorDb();
    await migrate(db);
    await seedIfEmpty(db);
    // Al abrir, reprogramar avisos por si cambió la fecha desde la última vez (sin pedir permiso).
    void syncBillReminders(db, today());
    return db;
  })();
  return opening;
}

export function DbProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    openOnce().then(setDb, (err) => {
      console.error(err);
      setFailed(true);
    });
  }, []);

  if (failed) return <p role="alert" className="p-6 text-xl">{t('app.error')}</p>;
  if (!db) return <p className="p-6 text-xl">{t('app.loading')}</p>;
  return <DbContext.Provider value={db}>{children}</DbContext.Provider>;
}

export function useDb(): Db {
  const db = useContext(DbContext);
  if (!db) throw new Error('useDb debe usarse dentro de DbProvider');
  return db;
}
