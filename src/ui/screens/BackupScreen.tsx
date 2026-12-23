import { useEffect, useId, useRef, useState } from 'react';
import { t } from '../../i18n';
import {
  BackupError,
  daysSinceBackup,
  exportData,
  markBackedUp,
  parseBackup,
  restoreData,
  summarize,
  type Backup,
} from '../../backup/backup';
import { decryptText, encryptText, isEncrypted, type EncryptedBackup } from '../../backup/crypto';
import { backupFileName, deliverBackup } from '../../backup/file';
import { syncBillReminders } from '../../bills/sync';
import { AutoBackup } from '../AutoBackup';
import { useDb } from '../DbContext';
import { applyPrivacy, getHideByDefault } from '../privacy';
import { useTools } from '../ToolsContext';

import { BigLink } from '../BigButton';
import { fullDate } from '../goalText';
import { today } from '../useMonth';

/** "1 movimiento", "3 movimientos". */
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Pasos de recuperar: pedir contraseña (si el archivo va cifrado) y luego confirmar qué se va a reemplazar. */
type Restore =
  | { step: 'password'; file: EncryptedBackup; error?: boolean }
  | { step: 'confirm'; backup: Backup };

/** Hace cuánto fue el último respaldo, en palabras; con 7 días o más, con aviso. */
function lastBackupText(days: number | null): string {
  if (days === null) return t('backup.never');
  if (days === 0) return 'Tu último respaldo fue hoy.';
  if (days === 1) return 'Tu último respaldo fue ayer.';
  return `${days >= 7 ? '⚠️ ' : ''}Tu último respaldo fue hace ${days} días.`;
}

/**
 * Pantalla "Respaldar mis datos" (`#/respaldo`, se abre desde Más o desde «Para hoy»): sacar una copia de los datos
 * del teléfono y recuperarla. Sin nube: la persona guarda el archivo.
 */
export function BackupScreen() {
  const db = useDb();
  const tools = useTools();
  const ids = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [days, setDays] = useState<number | null | undefined>(undefined);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [restore, setRestore] = useState<Restore | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [restoreError, setRestoreError] = useState('');

  useEffect(() => {
    daysSinceBackup(db).then(setDays);
  }, [db]);

  /** Arma el respaldo, lo cifra si hay contraseña y abre el menú Compartir para guardarlo. */
  async function makeBackup() {
    setBusy(true);
    setMessage(t('backup.making'));
    try {
      const json = JSON.stringify(await exportData(db));
      const text = password ? JSON.stringify(await encryptText(json, password)) : json;
      const ok = await deliverBackup(backupFileName(), text, t('backup.title'));
      if (ok) {
        await markBackedUp(db);
        setDays(0);
        setPassword('');
      }
      setMessage(ok ? t('backup.done') : t('backup.cancelled'));
    } finally {
      setBusy(false);
    }
  }

  /** Revisa que el contenido sea un respaldo válido y pasa a confirmar; si no, explica por qué. */
  function check(value: unknown) {
    try {
      setRestore({ step: 'confirm', backup: parseBackup(value) });
      setRestoreError('');
    } catch (err) {
      setRestore(null);
      setRestoreError(t(`restore.${err instanceof BackupError ? err.reason : 'corrupt'}`));
    }
  }

  /** Lee el archivo elegido. Si está cifrado pide la contraseña antes de revisarlo. */
  async function onFile(file: File | undefined) {
    setMessage('');
    setRestorePassword('');
    if (!file) return;
    let value: unknown;
    try {
      value = JSON.parse(await file.text());
    } catch {
      setRestore(null);
      setRestoreError(t('restore.notCentavo'));
      return;
    }
    if (isEncrypted(value)) {
      setRestore({ step: 'password', file: value });
      setRestoreError('');
    } else check(value);
    if (fileInput.current) fileInput.current.value = '';
  }

  /** Descifra con la contraseña escrita; si no es correcta, lo dice sin borrar lo escrito. */
  async function unlock() {
    if (restore?.step !== 'password') return;
    setBusy(true);
    try {
      check(JSON.parse(await decryptText(restore.file, restorePassword)));
    } catch {
      setRestore({ ...restore, error: true });
    } finally {
      setBusy(false);
    }
  }

  /** Reemplaza todos los datos por los del respaldo (todo o nada) y reprograma los avisos. */
  async function confirmRestore() {
    if (restore?.step !== 'confirm') return;
    setBusy(true);
    try {
      await restoreData(db, restore.backup);
      applyPrivacy(await getHideByDefault(db));
      void syncBillReminders(db, today());
      setRestore(null);
      setMessage(t('restore.done'));
    } catch {
      setRestoreError(t('restore.corrupt'));
      setRestore(null);
    } finally {
      setBusy(false);
    }
  }

  const summary = restore?.step === 'confirm' ? summarize(restore.backup) : null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('backup.title')}</h1>
      <p className="text-xl">{t('backup.intro')}</p>
      {days !== undefined && (
        <p className={`rounded-2xl p-4 text-xl font-semibold ring-2 ${days === null || days >= 7 ? 'bg-amber-50 text-amber-950 ring-amber-600' : 'bg-surface ring-stone-200'}`}>
          {lastBackupText(days)}
        </p>
      )}

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-pw`} className="text-xl font-semibold">{t('backup.password')}</label>
          <input
            id={`${ids}-pw`}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={`${ids}-pw-hint`}
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-2xl outline-none focus:border-emerald-800"
          />
          <p id={`${ids}-pw-hint`} className="text-stone-700">{t('backup.passwordHint')}</p>
        </div>
        <p className="text-lg text-stone-700">{t('backup.where')}</p>
        <button
          type="button"
          onClick={makeBackup}
          disabled={busy}
          className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white disabled:opacity-60"
        >
          🛟 {t('backup.make')}
        </button>
      </section>

      <div aria-live="polite">
        {message && <p className="rounded-2xl bg-toast px-5 py-3 text-lg text-white">{message}</p>}
      </div>

      <AutoBackup />

      <section className="flex flex-col gap-4 border-t-2 border-stone-200 pt-6">
        <h2 className="text-2xl font-bold">{t('restore.title')}</h2>
        <input
          ref={fileInput}
          id={`${ids}-file`}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <label
          htmlFor={`${ids}-file`}
          className="flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold"
        >
          📂 {t('restore.pick')}
        </label>
        <div aria-live="polite" className="flex flex-col gap-4">
          {restoreError && <p className="font-semibold text-red-900">{restoreError}</p>}

          {restore?.step === 'password' && (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                unlock();
              }}
            >
              <p className="text-lg">{t('restore.needPassword')}</p>
              <label htmlFor={`${ids}-rpw`} className="text-xl font-semibold">{t('restore.password')}</label>
              <input
                id={`${ids}-rpw`}
                type="password"
                autoComplete="current-password"
                value={restorePassword}
                onChange={(e) => {
                  setRestorePassword(e.target.value);
                  setRestore({ ...restore, error: false });
                }}
                aria-invalid={restore.error || undefined}
                className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-2xl outline-none focus:border-emerald-800"
              />
              {restore.error && <p className="font-semibold text-red-900">{t('restore.wrongPassword')}</p>}
              <button type="submit" disabled={busy} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white disabled:opacity-60">
                {t('restore.open')}
              </button>
            </form>
          )}

          {summary && (
            <div role="group" aria-label={t('restore.title')} className="flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700">
              <p className="text-lg">
                Respaldo del <strong>{fullDate(summary.exportedAt.slice(0, 10))}</strong>: {count(summary.transactions, 'movimiento')},{' '}
                {count(summary.accounts, 'cuenta')}, {count(summary.bills, 'recibo')} y {count(summary.goals, 'meta')}.
              </p>
              <p className="text-xl font-semibold text-red-900">⚠️ {t('restore.warning')}</p>
              <button type="button" onClick={confirmRestore} disabled={busy} className="min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white">
                {t('restore.yes')}
              </button>
              <button type="button" onClick={() => setRestore(null)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
                {t('restore.no')}
              </button>
            </div>
          )}
        </div>
      </section>

      {tools.csv && (
      <section className="flex flex-col gap-4 border-t-2 border-stone-200 pt-6">
        <BigLink to="/csv" icon="📊" label="Hoja de cálculo (CSV)" detail="Llevar a Excel o traer del banco" detailTone="info" />
      </section>
      )}
    </div>
  );
}
