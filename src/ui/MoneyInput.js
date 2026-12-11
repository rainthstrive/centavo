import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId } from 'react';
/** Campo grande para escribir una cantidad en pesos, con ayuda y mensaje de error accesibles. */
export function MoneyInput({ label, value, onChange, hint, error, size = 'big', }) {
    const id = useId();
    return (_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: id, className: "text-xl font-semibold", children: label }), _jsxs("div", { className: "flex items-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-4 focus-within:border-emerald-800", children: [_jsx("span", { "aria-hidden": "true", className: `${size === 'big' ? 'text-3xl' : 'text-2xl'} text-stone-600`, children: "$" }), _jsx("input", { id: id, inputMode: "decimal", autoComplete: "off", value: value, onChange: (e) => onChange(e.target.value), "aria-describedby": hint || error ? `${id}-hint` : undefined, "aria-invalid": error ? true : undefined, className: `min-h-16 w-full bg-transparent ${size === 'big' ? 'text-4xl' : 'text-2xl'} font-bold outline-none` })] }), (hint || error) && (_jsx("p", { id: `${id}-hint`, className: error ? 'font-semibold text-red-800' : 'text-stone-600', children: error || hint }))] }));
}
