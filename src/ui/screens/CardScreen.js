import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { longDate } from '../../bills/reminders';
import { daysBetween } from '../../bills/dates';
import { formatMoney } from '../../money/money';
import { cardOverview } from '../../repos/cards';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { today } from '../useMonth';
/** Estado de una tarjeta de crédito en palabras: cuánto debes, cuánto pagar y para cuándo. */
export function CardScreen() {
    const db = useDb();
    const { id = '' } = useParams();
    const [card, setCard] = useState(undefined);
    const now = today();
    useEffect(() => {
        cardOverview(db, id, now).then((c) => setCard(c ?? null));
    }, [db, id]);
    if (card === undefined)
        return null;
    if (card === null)
        return _jsx("p", { className: "text-xl", children: "No encontramos esta tarjeta." });
    const s = card.statement;
    const days = s ? daysBetween(now, s.dueDate) : null;
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsxs("h1", { className: "text-3xl font-bold", children: ["\uD83D\uDCB3 ", card.account.name] }), _jsxs("section", { className: "flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200", children: [_jsx("p", { className: "text-lg text-stone-700", children: "Debes hoy" }), _jsx("p", { className: "text-4xl font-bold", children: formatMoney(card.debt) }), card.available !== null && (_jsx("p", { className: `text-lg ${card.available < 0 ? 'font-semibold text-red-900' : ''}`, children: card.available < 0
                            ? `⚠️ Te pasaste ${formatMoney(-card.available)} de tu límite de ${formatMoney(card.account.creditLimit)}`
                            : `Te quedan ${formatMoney(card.available)} disponibles de ${formatMoney(card.account.creditLimit)}` }))] }), s ? (s.remaining > 0 ? (_jsxs("section", { className: `flex flex-col gap-2 rounded-2xl p-5 ring-2 ${days !== null && days <= 3 ? 'bg-amber-50 ring-amber-600' : 'bg-sky-50 ring-sky-700'}`, children: [_jsx("p", { className: "text-lg", children: "Para no pagar intereses, paga" }), _jsx("p", { className: "text-4xl font-bold", children: formatMoney(s.remaining) }), _jsx("p", { className: "text-xl font-semibold", children: days < 0
                            ? `⚠️ La fecha límite fue el ${longDate(s.dueDate)}. Paga lo antes posible.`
                            : days === 0
                                ? '⏰ Hoy es la fecha límite.'
                                : `antes del ${longDate(s.dueDate)} (faltan ${days} ${days === 1 ? 'día' : 'días'}).` }), s.noInterest > s.remaining && (_jsxs("p", { className: "text-lg", children: ["Ya abonaste ", formatMoney(s.noInterest - s.remaining), " de ", formatMoney(s.noInterest), "."] }))] })) : (_jsxs("section", { className: "rounded-2xl bg-emerald-50 p-5 text-xl font-semibold ring-2 ring-emerald-700", children: ["\u2705 Ya pagaste lo de tu corte del ", longDate(s.cut), ". No pagar\u00E1s intereses."] }))) : (_jsxs("section", { className: "flex flex-col gap-3 rounded-2xl bg-amber-50 p-5 ring-2 ring-amber-600", children: [_jsx("p", { className: "text-xl", children: "Escribe tu d\u00EDa de corte y tu d\u00EDa l\u00EDmite de pago para saber cu\u00E1nto pagar y no generar intereses." }), _jsx(BigLink, { to: `/cuentas/${card.account.id}`, icon: "\uD83D\uDCC5", label: "Poner fechas de la tarjeta" })] })), _jsx(BigLink, { to: `/mover?a=${card.account.id}`, icon: "\uD83D\uDCB8", label: "Pagar mi tarjeta", primary: true }), s && (_jsxs("dl", { className: "grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 rounded-2xl bg-white p-4 text-lg ring-1 ring-stone-200", children: [_jsx("dt", { children: "\u00DAltimo corte" }), _jsx("dd", { className: "text-right font-semibold", children: longDate(s.cut) }), _jsx("dt", { children: "Fecha l\u00EDmite de pago" }), _jsx("dd", { className: "text-right font-semibold", children: longDate(s.dueDate) }), s.msiPending > 0 && (_jsxs(_Fragment, { children: [_jsx("dt", { children: "Meses sin intereses que se cobran despu\u00E9s" }), _jsx("dd", { className: "text-right font-semibold", children: formatMoney(s.msiPending) })] }))] })), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsx("h2", { className: "text-2xl font-bold", children: "Compras a meses sin intereses" }), card.msi.length === 0 ? (_jsx("p", { className: "text-lg text-stone-700", children: "No tienes compras a meses en esta tarjeta. Al registrar un gasto con ella, puedes decir que fue a meses." })) : (_jsx("ul", { className: "flex flex-col gap-3", children: card.msi.map((m) => (_jsxs("li", { className: "flex flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsxs("span", { className: "flex items-baseline justify-between gap-3 text-lg", children: [_jsx("span", { className: "min-w-0 font-semibold [overflow-wrap:anywhere]", children: m.description }), _jsx("span", { className: "shrink-0 font-bold", children: formatMoney(m.amount) })] }), _jsx("span", { "aria-hidden": "true", className: "relative block h-3 rounded-full bg-stone-200", children: _jsx("span", { className: "absolute inset-y-0 left-0 rounded-full bg-emerald-700", style: { width: `${(m.paidInstallments / m.months) * 100}%` } }) }), _jsxs("span", { className: "text-lg", children: ["Van ", m.paidInstallments, " de ", m.months, " meses (", formatMoney(m.monthly), " al mes). Faltan ", formatMoney(m.pending), "."] }), _jsxs("span", { className: "text-stone-700", children: ["Compra del ", fullDate(m.date)] })] }, m.transactionId))) }))] }), _jsx(BigLink, { to: `/cuentas/${card.account.id}`, icon: "\u270F\uFE0F", label: "Cambiar datos de la tarjeta" })] }));
}
