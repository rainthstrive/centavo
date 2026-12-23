import { useEffect, useId, useState, type FormEvent } from 'react';
import { autoBackupState, runAutoBackup, turnOffAutoBackup, turnOnAutoBackup, type AutoBackupState } from '../backup/auto';
import { canAutoCopy } from '../backup/file';
import { t } from '../i18n';
import { useDb } from './DbContext';
import { fullDate } from './goalText';
import { Switch } from './Switch';
import { today } from './useMonth';

/** Lo mínimo para la contraseña: el archivo queda en una carpeta que otras apps podrían copiar. */
const MIN_PASSWORD = 8;

/** Fecha local ('YYYY-MM-DD') de una fecha ISO. */
const localDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Parte de Respaldar mis datos: encender la copia automática con su contraseña, y ver cómo va. */
export function AutoBackup() {
  const db = useDb();
  const id = useId();
  const [state, setState] = useState<AutoBackupState | null>(null);
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => autoBackupState(db).then(setState);
  useEffect(() => void load(), [db]);
  if (!canAutoCopy() || !state) return null;

  /** Encendida, la apaga; apagada, abre o cierra el formulario de la contraseña. */
  async function flip() {
    setError('');
    if (!state!.on) return setAsking(!asking);
    await turnOffAutoBackup(db);
    await load();
  }

  /** Revisa la contraseña y guarda la primera copia: si no se puede guardar, es mejor saberlo ahora. */
  async function turnOn(e: FormEvent) {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(t('auto.short'));
    if (password !== repeat) return setError(t('auto.different'));
    setError('');
    setBusy(true);
    try {
      if (!(await turnOnAutoBackup(db, password))) return setError(t('auto.couldNot'));
      setAsking(false);
      setPassword('');
      setRepeat('');
      await load();
    } finally {
      setBusy(false);
    }
  }

  /** Reintenta después de una copia fallida. */
  async function retry() {
    setBusy(true);
    try {
      await runAutoBackup(db);
      await load();
    } finally {
      setBusy(false);
    }
  }

  const field = 'min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-2xl font-normal outline-none focus:border-emerald-800';
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-4 border-t-2 border-stone-200 pt-6">
      <h2 id={`${id}-title`} className="text-2xl font-bold">{t('auto.title')}</h2>
      <Switch on={state.on} label={t('auto.setting')} detail={t('auto.detail')} onClick={() => void flip()} />
      {asking && !state.on && (
        <form onSubmit={turnOn} noValidate className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-xl font-semibold">
            {t('auto.password')}
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={`${id}-hint`} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-xl font-semibold">
            {t('auto.repeat')}
            <input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className={field} />
          </label>
          <p id={`${id}-hint`} className="text-lg text-stone-700">{t('auto.passwordHint')}</p>
          <button type="submit" disabled={busy} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white disabled:opacity-60">
            {t('auto.turnOn')}
          </button>
        </form>
      )}
      <div aria-live="polite" className="flex flex-col gap-3 text-lg">
        {error && <p className="font-semibold text-red-900">{error}</p>}
        {state.on && !state.failed && state.lastAt && (
          <p className="font-semibold">✅ {localDate(state.lastAt) === today() ? t('auto.lastToday') : `La última copia es del ${fullDate(localDate(state.lastAt))}.`}</p>
        )}
        {state.on && state.failed && (
          <>
            <p className="font-semibold text-amber-900">⚠️ {t('auto.failed')}</p>
            <button type="button" onClick={() => void retry()} disabled={busy} className="min-h-14 rounded-2xl border-2 border-stone-400 bg-surface px-5 font-semibold disabled:opacity-60">
              {t('error.retry')}
            </button>
          </>
        )}
        {state.on && <p className="text-stone-700">{t('auto.where')}</p>}
      </div>
    </section>
  );
}
