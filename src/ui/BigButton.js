import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from 'react-router';
/** Botón grande (mínimo 64 px de alto) con icono y texto, pensado para dedos y vista cansada. */
export function BigLink({ to, icon, label, detail, detailTone = 'warn', primary = false, }) {
    return (_jsxs(Link, { to: to, className: `flex min-h-16 items-center gap-4 rounded-2xl border-2 px-5 py-4 text-xl font-semibold ${primary ? 'border-emerald-800 bg-emerald-800 text-white' : 'border-stone-300 bg-white text-stone-900'}`, children: [_jsx("span", { "aria-hidden": "true", className: "text-3xl", children: icon }), _jsxs("span", { className: "flex flex-col", children: [label, detail && (_jsx("span", { className: `text-lg ${detailTone === 'warn' ? 'font-bold text-amber-900' : 'font-normal text-stone-700'}`, children: detail }))] })] }));
}
