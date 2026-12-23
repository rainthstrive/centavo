import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigationType } from 'react-router';
import { t, type MessageKey } from '../i18n';
import { ToastProvider } from './Toast';
import { hasPrivacyButton, PrivacyButton } from './PrivacyButton';
import { ScreenGuard } from './ScreenGuard';
import { clearDraft } from './movementDraft';
import { useKeyboardOpen } from './useKeyboardOpen';

/**
 * Las cuatro secciones del menú de abajo. `match` son las rutas que cuentan como «estar» en esa sección,
 * para que el menú marque dónde estás aunque entres a una pantalla de adentro (por ejemplo, Mis cuentas está en Más).
 * «Gasté» no va aquí: es el botón principal de Inicio, y tenerlo dos veces hacía dudar de si eran cosas distintas.
 */
const items: { to: string; icon: IconName; label: MessageKey; match: string[] }[] = [
  { to: '/', icon: 'home', label: 'nav.home', match: [] },
  { to: '/resumen', icon: 'list', label: 'nav.summary', match: ['/resumen', '/movimientos', '/presupuesto'] },
  { to: '/recibos', icon: 'receipt', label: 'nav.bills', match: ['/recibos'] },
  {
    to: '/mas',
    icon: 'more',
    label: 'nav.more',
    match: ['/mas', '/categorias', '/cuentas', '/tarjeta', '/inversion', '/mover', '/metas', '/fijos', '/respaldo', '/csv', '/impuestos', '/patrimonio', '/prevision'],
  },
];

/** Si la ruta `path` pertenece a la sección del menú. Inicio solo cuenta en `/` exacto. */
function inSection(path: string, item: (typeof items)[number]): boolean {
  if (item.to === '/') return path === '/';
  return item.match.some((m) => path === m || path.startsWith(`${m}/`));
}

type IconName = 'home' | 'list' | 'receipt' | 'more';

/** Íconos de línea de un solo color para el menú: se leen igual en cualquier teléfono y no compiten con el texto. */
function NavIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    home: (
      <>
        <path d="M3 11l9-8 9 8" />
        <path d="M5 10v10h14V10" />
      </>
    ),
    list: (
      <>
        <path d="M9 6h12M9 12h12M9 18h12" />
        <circle cx="4" cy="6" r="1" />
        <circle cx="4" cy="12" r="1" />
        <circle cx="4" cy="18" r="1" />
      </>
    ),
    receipt: (
      <>
        <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" />
        <path d="M9 8h6M9 12h6" />
      </>
    ),
    more: (
      <>
        <circle cx="5" cy="12" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
        <circle cx="19" cy="12" r="1.5" />
      </>
    ),
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

/** Estructura común: contenido arriba, navegación fija abajo (siempre con icono y texto) y los avisos breves. */
export function Layout() {
  // En la bienvenida no hay menú: una sola cosa a la vez.
  const path = useLocation().pathname;
  const focused = path === '/bienvenida';
  const eye = hasPrivacyButton(path);
  const navRef = useRef<HTMLElement>(null);
  // Con el teclado abierto el menú se quita: ese espacio es para ver lo que se está llenando.
  const typing = useKeyboardOpen();

  // Cada pantalla nueva empieza desde arriba. Al regresar (POP) el navegador vuelve solo a donde estabas.
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (navigation !== 'POP') window.scrollTo(0, 0);
    // Lo escrito en Gasté solo se guarda mientras se crea una categoría; si se fue a otro lado, se olvida.
    if (!['/gasto', '/ingreso', '/categorias/nueva'].includes(path)) clearDraft();
  }, [path]);

  // Publica la altura real del menú (cambia con el tamaño de letra y la zona segura) en `--nav-h`,
  // para que las barras fijas de cada pantalla, como «Guardar gasto», queden justo encima.
  useEffect(() => {
    const nav = navRef.current;
    const root = document.documentElement;
    if (!nav) {
      root.style.setProperty('--nav-h', '0px');
      return;
    }
    const update = () => root.style.setProperty('--nav-h', `${nav.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [focused]);

  return (
    <ToastProvider>
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <main className={`relative flex-1 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32 ${eye ? 'with-eye' : ''}`}>
        {eye && <PrivacyButton />}
        {/* La llave hace que cada pantalla entre con su animación (`screen-in` en index.css). */}
        <div key={path} className="screen-in">
          <ScreenGuard>
            <Outlet />
          </ScreenGuard>
        </div>
      </main>
      {!focused && (
      <nav
        ref={navRef}
        aria-label="Principal"
        className={`fixed inset-x-0 bottom-0 z-20 border-t-2 border-stone-300 bg-surface pb-[env(safe-area-inset-bottom)] ${typing ? 'hidden' : ''}`}
      >
        <ul className="mx-auto grid max-w-xl grid-cols-4">
          {items.map((item) => {
            const active = inSection(path, item);
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-full min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-center text-base leading-tight ${
                    active ? 'bg-emerald-50 font-bold text-emerald-900' : 'text-stone-700'
                  }`}
                >
                  <NavIcon name={item.icon} />
                  {t(item.label)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      )}
    </div>
    </ToastProvider>
  );
}
