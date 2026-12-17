import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { t, type MessageKey } from '../i18n';
import { ToastProvider } from './Toast';

/** Las cinco secciones del menú de abajo. */
const items: { to: string; icon: string; label: MessageKey }[] = [
  { to: '/', icon: '🏠', label: 'nav.home' },
  { to: '/gasto', icon: '➕', label: 'nav.expense' },
  { to: '/recibos', icon: '🧾', label: 'nav.bills' },
  { to: '/metas', icon: '🎯', label: 'nav.goals' },
  { to: '/resumen', icon: '📊', label: 'nav.summary' },
];

/** Estructura común: contenido arriba, navegación fija abajo (siempre con icono y texto) y los avisos breves. */
export function Layout() {
  // En la bienvenida no hay menú: una sola cosa a la vez.
  const focused = useLocation().pathname === '/bienvenida';
  const navRef = useRef<HTMLElement>(null);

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
      <main className="flex-1 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32">
        <Outlet />
      </main>
      {!focused && (
      <nav
        ref={navRef}
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-stone-300 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {items.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 py-2 text-center text-sm leading-tight ${
                    isActive ? 'bg-emerald-50 font-bold text-emerald-900' : 'text-stone-700'
                  }`
                }
              >
                <span aria-hidden="true" className="text-2xl">{item.icon}</span>
                {t(item.label)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      )}
    </div>
    </ToastProvider>
  );
}
