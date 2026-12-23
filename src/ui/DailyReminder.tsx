import { useEffect, useId, useState } from 'react';
import { syncBillReminders } from '../bills/sync';
import { DEFAULT_DAILY_TIME, getDailyTime, setDailyTime } from '../daily/reminders';
import { t } from '../i18n';
import { useDb } from './DbContext';
import { Switch } from './Switch';
import { today } from './useMonth';

/** Ajuste de Más: recordar cada día anotar los gastos, a la hora que se elija. */
export function DailyReminder() {
  const db = useDb();
  const id = useId();
  /** Hora elegida, null si está apagado, undefined mientras se lee. */
  const [time, setTime] = useState<string | null | undefined>(undefined);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    getDailyTime(db).then(setTime);
  }, [db]);
  if (time === undefined) return null;

  /** Guarda la hora (o lo apaga) y reprograma los avisos. Al encenderlo pide permiso; si lo niegan, queda apagado. */
  async function change(next: string | null) {
    setDenied(false);
    setTime(next);
    await setDailyTime(db, next);
    if ((await syncBillReminders(db, today(), next !== null)) === 'denied' && next) {
      await setDailyTime(db, null);
      setTime(null);
      setDenied(true);
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3">
      <h2 id={`${id}-title`} className="text-2xl font-bold">{t('daily.title')}</h2>
      <Switch
        on={time !== null}
        label={t('daily.setting')}
        detail={t('daily.detail')}
        states={['Encendido', 'Apagado']}
        onClick={() => void change(time === null ? DEFAULT_DAILY_TIME : null)}
      />
      <p aria-live="polite" className="text-lg font-semibold text-amber-900 empty:hidden">{denied ? t('daily.denied') : ''}</p>
      {time !== null && (
        <label className="flex flex-col gap-1 text-lg font-semibold">
          {t('daily.time')}
          <input
            type="time"
            value={time}
            // Al borrar la hora el campo queda vacío un momento: se espera a que haya una completa.
            onChange={(e) => e.target.value && void change(e.target.value)}
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-2xl font-normal"
          />
        </label>
      )}
    </section>
  );
}
