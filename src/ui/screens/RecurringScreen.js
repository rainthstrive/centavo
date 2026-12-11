import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { longDate } from '../../bills/reminders';
import { formatMoney } from '../../money/money';
import { listRecurring } from '../../repos/recurring';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { frequencyText } from '../recurringText';
import { UndoToast } from '../UndoToast';
/** Pagos e ingresos que se repiten igual (sueldo, renta, suscripciones). Centavo los anota solo. */
export function RecurringScreen() {
    const db = useDb();
    const location = useLocation();
    const message = location.state?.saved ?? '';
    const [items, setItems] = useState(null);
    useEffect(() => {
        listRecurring(db).then(setItems);
    }, [db]);
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: "Pagos e ingresos fijos" }), _jsx("p", { className: "text-xl", children: "Lo que entra o sale igual cada mes, como tu sueldo, la renta o una suscripci\u00F3n. Centavo lo anota solo el d\u00EDa que toca, y siempre puedes deshacerlo." }), _jsx(UndoToast, { message: message }), items && items.length === 0 && _jsx("p", { className: "text-xl text-stone-700", children: "Todav\u00EDa no tienes ninguno." }), _jsx("ul", { className: "flex flex-col gap-3", children: items?.map((r) => (_jsx("li", { children: _jsxs(Link, { to: `/fijos/${r.id}`, className: `flex min-h-16 items-center gap-3 rounded-2xl border-2 px-4 py-3 ${r.active ? 'border-stone-300 bg-white' : 'border-dashed border-stone-400 bg-stone-100'}`, children: [_jsx("span", { "aria-hidden": "true", className: "text-3xl", children: r.icon ?? (r.kind === 'income' ? '💰' : '🧾') }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsx("span", { className: "text-xl font-semibold [overflow-wrap:anywhere]", children: r.name }), _jsxs("span", { className: `text-xl font-bold ${r.kind === 'income' ? 'text-emerald-900' : ''}`, children: [r.kind === 'income' ? 'Entra' : 'Sale', " ", formatMoney(r.amount)] }), _jsx("span", { className: "text-lg text-stone-700", children: frequencyText(r.frequency, r.day) }), _jsx("span", { className: "text-lg text-stone-700", children: r.active ? `Siguiente: ${longDate(r.nextDate)}` : 'En pausa: no se anota' })] }), _jsx("span", { className: "text-lg font-bold text-emerald-900 underline", children: "Cambiar" })] }) }, r.id))) }), _jsx(BigLink, { to: "/fijos/nuevo", icon: "\u2795", label: "Agregar un pago o ingreso fijo", primary: true })] }));
}
