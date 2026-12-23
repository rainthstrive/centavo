import { t } from '../i18n';
import { setAmountsHidden, useAmountsHidden } from './privacy';

/**
 * Pantallas sin nada que ocultar: solo hay opciones o un formulario vacío que la persona va a llenar.
 * El ojo ahí no haría nada, así que no sale.
 */
const nothingToHide = /^\/(bienvenida|gasto|ingreso|respaldo|mas\/herramientas|categorias(\/.*)?|.*\/(nuevo|nueva))$/;

/** Si en la ruta `path` sale el botón del ojo. */
export function hasPrivacyButton(path: string): boolean {
  return !nothingToHide.test(path);
}

/** El botón del ojo, arriba a la derecha: muestra u oculta las cantidades de toda la app. */
export function PrivacyButton() {
  const hidden = useAmountsHidden();
  const label = t(hidden ? 'privacy.show' : 'privacy.hide');
  return (
    <button
      type="button"
      aria-label={`${label} ${t('privacy.what')}`}
      onClick={() => setAmountsHidden(!hidden)}
      className="absolute top-[max(1rem,env(safe-area-inset-top))] right-3 z-10 flex min-h-14 min-w-16 flex-col items-center justify-center rounded-2xl px-2 text-base leading-tight font-semibold text-emerald-900"
    >
      {/* El dibujo dice cómo está ahora (ojo tachado = oculto) y el texto, qué pasa al tocarlo. */}
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        {hidden && <path d="M4 3l16 18" />}
      </svg>
      {label}
    </button>
  );
}
