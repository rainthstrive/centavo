import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { t } from '../i18n';
import { BigLink } from './BigButton';
import { useToast } from './Toast';

/**
 * Qué se ve cuando algo falla. Sin esto, un error al dibujar deja toda la app en blanco, y uno al leer o guardar no se
 * nota. El error solo se escribe en la consola del teléfono: Centavo no manda reportes a ningún lado.
 */

/** Atrapa los errores al dibujar lo que tiene adentro y muestra `fallback` en su lugar. */
export class ErrorBoundary extends Component<{ fallback: (retry: () => void) => ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback(() => this.setState({ failed: false })) : this.props.children;
  }
}

/** Mensaje con salidas: intentar otra vez, ir a Inicio o respaldar. El menú de abajo sigue ahí. */
function ScreenError({ onRetry }: { onRetry: () => void }) {
  const path = useLocation().pathname;
  return (
    <div role="alert" className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t('error.title')}</h1>
      <p className="text-xl">{t('error.detail')}</p>
      <button type="button" onClick={onRetry} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        {t('error.retry')}
      </button>
      {path !== '/' && <BigLink to="/" icon="🏠" label={t('error.home')} />}
      {path !== '/respaldo' && <BigLink to="/respaldo" icon="🛟" label={t('home.backup')} />}
    </div>
  );
}

/**
 * Envuelve cada pantalla (en `Layout`, dentro de los avisos breves). Un error al dibujar muestra el mensaje completo.
 * Uno al leer datos también, si dejó la pantalla vacía; si ya había algo a la vista, solo un aviso breve.
 */
export function ScreenGuard({ children }: { children: ReactNode }) {
  const toast = useToast();
  const box = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    const onReject = () => {
      if (box.current?.textContent) toast({ message: t('error.toast') });
      else setEmpty(true);
    };
    window.addEventListener('unhandledrejection', onReject);
    return () => window.removeEventListener('unhandledrejection', onReject);
  }, [toast]);

  if (empty) return <ScreenError onRetry={() => setEmpty(false)} />;
  return (
    <ErrorBoundary fallback={(retry) => <ScreenError onRetry={retry} />}>
      <div ref={box}>{children}</div>
    </ErrorBoundary>
  );
}

/** Último recurso, si falla algo fuera de las pantallas (el menú o el arranque): volver a abrir la app. */
export function AppError() {
  return (
    <div role="alert" className="flex flex-col gap-4 p-6">
      <h1 className="text-3xl font-bold">{t('error.title')}</h1>
      <p className="text-xl">{t('error.detail')}</p>
      <button type="button" onClick={() => window.location.replace(window.location.pathname)} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        {t('error.reopen')}
      </button>
    </div>
  );
}
