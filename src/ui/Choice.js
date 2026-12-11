import { jsx as _jsx } from "react/jsx-runtime";
/** Botón grande de opción (se marca con borde, fondo y negritas, no solo con color). */
export function Choice({ selected, onClick, children }) {
    return (_jsx("button", { type: "button", "aria-pressed": selected, onClick: onClick, className: `flex min-h-16 min-w-0 items-center justify-center gap-2 rounded-2xl border-2 px-3 py-2 text-lg ${selected ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-white'}`, children: children }));
}
