import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useEffect, useState } from 'react';
import { openCapacitorDb } from '../db/capacitor';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { syncBillReminders } from '../bills/sync';
import { today } from './useMonth';
import { t } from '../i18n';
const DbContext = createContext(null);
let opening = null;
function openOnce() {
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
export function DbProvider({ children }) {
    const [db, setDb] = useState(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        openOnce().then(setDb, (err) => {
            console.error(err);
            setFailed(true);
        });
    }, []);
    if (failed)
        return _jsx("p", { role: "alert", className: "p-6 text-xl", children: t('app.error') });
    if (!db)
        return _jsx("p", { className: "p-6 text-xl", children: t('app.loading') });
    return _jsx(DbContext.Provider, { value: db, children: children });
}
export function useDb() {
    const db = useContext(DbContext);
    if (!db)
        throw new Error('useDb debe usarse dentro de DbProvider');
    return db;
}
