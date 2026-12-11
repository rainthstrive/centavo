import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { NavLink, Outlet } from 'react-router';
import { t } from '../i18n';
const items = [
    { to: '/', icon: '🏠', label: 'nav.home' },
    { to: '/gasto', icon: '➕', label: 'nav.expense' },
    { to: '/recibos', icon: '🧾', label: 'nav.bills' },
    { to: '/metas', icon: '🎯', label: 'nav.goals' },
    { to: '/resumen', icon: '📊', label: 'nav.summary' },
];
/** Estructura común: contenido arriba y navegación fija abajo, siempre con icono y texto. */
export function Layout() {
    return (_jsxs("div", { className: "mx-auto flex min-h-dvh max-w-xl flex-col", children: [_jsx("main", { className: "flex-1 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32", children: _jsx(Outlet, {}) }), _jsx("nav", { "aria-label": "Principal", className: "fixed inset-x-0 bottom-0 border-t-2 border-stone-300 bg-white pb-[env(safe-area-inset-bottom)]", children: _jsx("ul", { className: "mx-auto grid max-w-xl grid-cols-5", children: items.map((item) => (_jsx("li", { children: _jsxs(NavLink, { to: item.to, end: item.to === '/', className: ({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 py-2 text-center text-sm leading-tight ${isActive ? 'bg-emerald-50 font-bold text-emerald-900' : 'text-stone-700'}`, children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: item.icon }), t(item.label)] }) }, item.to))) }) })] }));
}
