/**
 * Avisos breves («toast») que flotan encima del menú de abajo: «Gasto guardado», «Listo, lo quitamos»…
 * No tapan la pantalla ni piden que la cierres: se van solos después de unos segundos, y mientras están
 * se puede tocar Deshacer. Hay un solo aviso a la vez; uno nuevo reemplaza al anterior.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useLocation } from 'react-router';
import { t } from '../i18n';
import { playSound, type Sound } from './effects';
import { hideMoneyIn } from './privacy';

/** Lo que se muestra en un aviso. */
export type ToastOptions = {
  /** El texto, en lenguaje llano y con punto final. */
  message: string;
  /** Si se pasa, aparece el botón Deshacer; al tocarlo se cierra el aviso y se ejecuta esto. */
  onUndo?: () => void | Promise<void>;
  /** Para algo que se logró hacer (guardar, pagar, apartar): agrega una palomita y toca este sonido. */
  success?: Exclude<Sound, 'undo'>;
};

/** Un aviso con la pantalla en la que se pidió, para no mostrarlo en otra. */
type ShownToast = ToastOptions & { id: number; pathname: string };

const ToastContext = createContext<((toast: ToastOptions, pathname: string) => void) | null>(null);

/**
 * Cuánto tiempo (ms) se queda un aviso. Con Deshacer o con mucho texto se queda más, para que dé tiempo
 * de leerlo con calma; además el tiempo se detiene mientras el dedo, el ratón o el foco están encima.
 */
export function toastDuration({ message, onUndo }: ToastOptions): number {
  return Math.max(onUndo ? 10_000 : 6_000, message.length * 70);
}

/**
 * Da acceso a `useToast()` a todas las pantallas y dibuja el aviso. Va dentro del router (en `Layout`),
 * porque cada aviso pertenece a la pantalla que lo pidió: si la persona se va a otra, el aviso se quita
 * (su Deshacer ya no tendría sentido ahí).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [toast, setToast] = useState<ShownToast | null>(null);
  const nextId = useRef(0);

  const show = useCallback((options: ToastOptions, from: string) => {
    nextId.current += 1;
    setToast({ ...options, id: nextId.current, pathname: from });
    if (options.success) void playSound(options.success);
  }, []);

  const visible = toast && toast.pathname === pathname ? toast : null;

  return (
    <ToastContext.Provider value={show}>
      {children}
      <ToastView toast={visible} onClose={() => setToast(null)} />
    </ToastContext.Provider>
  );
}

/**
 * Devuelve la función para mostrar un aviso breve, por ejemplo
 * `toast({ message: 'Gasto guardado: $150.00.', onUndo: () => deshacer(id) })`.
 * El `onUndo` debe llevar consigo lo que va a deshacer (el id), no leerlo del estado de la pantalla,
 * porque el estado todavía no se ha actualizado cuando se pide el aviso.
 */
export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast va dentro de <ToastProvider>');
  // El aviso queda ligado a la pantalla que lo pide, aunque llegue tarde (después de guardar algo lento).
  const { pathname } = useLocation();
  return useCallback((toast: ToastOptions) => show(toast, pathname), [show, pathname]);
}

/** El aviso en sí: fijo encima del menú (y de la barra de guardar, si la pantalla tiene una). */
function ToastView({ toast, onClose }: { toast: ShownToast | null; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Un aviso nuevo empieza sin pausa: el botón que se tocó en el anterior (Deshacer) ya no existe.
  useEffect(() => setPaused(false), [toast?.id]);

  // Cada aviso nuevo empieza su propia cuenta; si está en pausa, la cuenta empieza de nuevo al soltarlo.
  useEffect(() => {
    if (!toast || paused) return;
    const timer = setTimeout(onClose, toastDuration(toast));
    return () => clearTimeout(timer);
  }, [toast?.id, paused]);

  /** Quita la pausa solo si el foco salió del aviso de verdad (no al pasar de un botón a otro). */
  const leave = (next: EventTarget | null) => {
    if (!(next instanceof Node) || !boxRef.current?.contains(next)) setPaused(false);
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 mx-auto max-w-xl px-5"
      style={{ bottom: 'calc(var(--nav-h, 0px) + var(--bar-h, 0px) + 0.75rem)' }}
    >
      {/* La región siempre existe, para que el lector de pantalla lea cada aviso nuevo en cuanto aparece. */}
      <div role="status" aria-live="polite">
        {toast && (
          <div
            key={toast.id}
            ref={boxRef}
            onPointerEnter={() => setPaused(true)}
            onPointerLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={(e) => leave(e.relatedTarget)}
            className="toast-in pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl bg-toast px-5 py-3 text-lg text-white shadow-xl"
          >
            <span className="flex min-w-[12rem] flex-1 items-center gap-3">
              {toast.success && (
                <svg aria-hidden="true" viewBox="0 0 28 28" className="h-7 w-7 shrink-0">
                  <circle cx="14" cy="14" r="14" className="fill-emerald-600" />
                  <path d="M7.5 14.5l4.5 4.5 8.5-9.5" className="check-draw" fill="none" stroke="white" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              <span className="min-w-0 flex-1">{hideMoneyIn(toast.message)}</span>
            </span>
            <span className="flex shrink-0 gap-2">
              {toast.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    const undo = toast.onUndo!;
                    onClose();
                    void playSound('undo');
                    void undo();
                  }}
                  className="min-h-12 rounded-xl border-2 border-white px-4 font-bold"
                >
                  {t('common.undo')}
                </button>
              )}
              <button type="button" onClick={onClose} className="min-h-12 rounded-xl px-3 text-white underline">
                {t('common.close')}
              </button>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Para pantallas con una barra fija abajo (como «Guardar gasto»): publica su altura en `--bar-h`
 * para que los avisos salgan encima de ella y no la tapen. Al salir de la pantalla vuelve a 0.
 */
export function useFixedBarHeight(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const bar = ref.current;
    const root = document.documentElement;
    if (!bar) return;
    const update = () => root.style.setProperty('--bar-h', `${bar.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.setProperty('--bar-h', '0px');
    };
  }, [ref]);
}
