import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { askUnlock, loadAppLock, shouldLock } from './appLock';
import { useDb } from './DbContext';

/**
 * Tapa la app hasta que se ponga la huella o el PIN, si está encendido en Más. Al abrir no se dibuja nada detrás; al
 * volver después de un rato la pantalla se queda como estaba, solo tapada, para no perder lo que se estaba escribiendo.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const db = useDb();
  const [locked, setLocked] = useState<boolean | null>(null);
  /** Si ya se abrió una vez: desde entonces la app se queda montada detrás del bloqueo. */
  const [opened, setOpened] = useState(false);
  /** Mientras el sistema pide el PIN, la app pasa a segundo plano: eso no cuenta como salir. */
  const asking = useRef(false);
  const leftAt = useRef<number | null>(null);

  /** Pide la huella o el PIN y abre si es correcto. Si algo falla se queda bloqueada, con el botón para reintentar. */
  async function ask() {
    asking.current = true;
    try {
      if ((await askUnlock()) === 'cancelled') return;
      leftAt.current = null;
      setLocked(false);
      setOpened(true);
    } catch (err) {
      console.error(err);
    } finally {
      asking.current = false;
    }
  }

  useEffect(() => {
    void loadAppLock(db).then((on) => {
      setLocked(on);
      if (on) void ask();
      else setOpened(true);
    });
    const onChange = () => {
      if (document.visibilityState === 'hidden') {
        if (!asking.current) leftAt.current = Date.now();
      } else if (!asking.current && shouldLock(leftAt.current, Date.now())) {
        setLocked(true);
        void ask();
      }
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [db]);

  return (
    <>
      {opened && <div inert={locked === true}>{children}</div>}
      {locked && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 overflow-y-auto bg-stone-50 p-6 text-center">
          <span aria-hidden="true" className="text-6xl">🔒</span>
          <h1 className="text-3xl font-bold">{t('lock.title')}</h1>
          <p className="text-xl">{t('lock.detail')}</p>
          <button type="button" onClick={() => void ask()} className="min-h-16 w-full max-w-sm rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
            {t('lock.open')}
          </button>
        </div>
      )}
    </>
  );
}
