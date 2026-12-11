import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { budgetOverview, setBudget } from '../../repos/budgets';
import { listMovements, monthlyTotals, removeTransaction, restoreTransaction, savingsRate, shiftMonth, } from '../../repos/transactions';
import { BigLink } from '../BigButton';
import { describeBudget, monthLabel, shortMonthLabel } from '../budgetText';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { UndoToast } from '../UndoToast';
import { currentMonth } from '../useMonth';
/** Cuánto entró, cuánto salió y en qué, mes por mes. Legible sin saber leer gráficas. */
export function SummaryScreen() {
    const db = useDb();
    const thisMonth = currentMonth();
    const [params, setParams] = useSearchParams();
    const requested = params.get('mes');
    const month = requested && /^\d{4}-\d{2}$/.test(requested) && requested <= thisMonth ? requested : thisMonth;
    const location = useLocation();
    const navigate = useNavigate();
    const change = location.state?.budgetChange;
    const [lines, setLines] = useState(null);
    const [trend, setTrend] = useState([]);
    const [totals, setTotals] = useState({ month, income: 0, expense: 0 });
    const [moves, setMoves] = useState([]);
    const [confirmId, setConfirmId] = useState(null);
    const [undo, setUndo] = useState(change ? { message: change.message, run: () => setBudget(db, change.categoryId, thisMonth, change.previous ?? 0) } : null);
    const [message, setMessage] = useState(change?.message ?? '');
    async function load() {
        // La tendencia siempre termina en el mes actual para poder saltar a cualquiera de los últimos 12.
        const [l, tr, [tot], mv] = await Promise.all([
            budgetOverview(db, month),
            monthlyTotals(db, thisMonth, 12),
            monthlyTotals(db, month, 1),
            listMovements(db, month),
        ]);
        setLines(l);
        setTrend(tr);
        setTotals(tot);
        setMoves(mv);
    }
    useEffect(() => {
        load();
        setConfirmId(null);
    }, [db, month]);
    function goTo(m) {
        setParams(m === thisMonth ? {} : { mes: m }, { replace: true });
        setMessage('');
        setUndo(null);
        window.scrollTo(0, 0);
    }
    async function runUndo() {
        if (!undo)
            return;
        await undo.run();
        if (change)
            navigate({ search: location.search }, { replace: true, state: null });
        setUndo(null);
        setMessage(t('expense.undone'));
        await load();
    }
    async function remove(id) {
        const rows = await removeTransaction(db, id);
        setConfirmId(null);
        if (rows.length) {
            setUndo({ message: t('stats.deleted'), run: () => restoreTransaction(db, rows) });
            setMessage(t('stats.deleted'));
        }
        await load();
    }
    const left = totals.income - totals.expense;
    const rate = savingsRate(totals);
    const visible = (lines ?? []).filter((l) => l.spent > 0 || l.limit !== null);
    // Sin límite, la barra compara contra la categoría con más gasto; con límite, la barra llena es el límite.
    const maxSpent = Math.max(1, ...visible.map((l) => l.spent));
    // Solo desde el primer mes con movimientos, para no llenar la lista de meses vacíos.
    const firstActive = trend.findIndex((m) => m.income > 0 || m.expense > 0);
    const recentTrend = trend.slice(firstActive === -1 ? trend.length - 1 : firstActive).reverse();
    const maxTrend = Math.max(1, ...trend.flatMap((m) => [m.income, m.expense]));
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('summary.title') }), _jsxs("nav", { "aria-label": "Elegir mes", className: "flex items-center justify-between gap-2", children: [_jsxs("button", { type: "button", onClick: () => goTo(shiftMonth(month, -1)), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold", children: [_jsx("span", { "aria-hidden": "true", children: "\u25C0 " }), t('stats.prev')] }), _jsx("p", { "aria-live": "polite", className: "text-center text-xl font-bold", children: monthLabel(month) }), _jsxs("button", { type: "button", onClick: () => goTo(shiftMonth(month, 1)), disabled: month >= thisMonth, className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold disabled:invisible", children: [t('stats.next'), _jsx("span", { "aria-hidden": "true", children: " \u25B6" })] })] }), _jsxs("section", { className: "flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200", children: [_jsxs("dl", { className: "grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xl", children: [_jsx("dt", { children: t('stats.in') }), _jsx("dd", { className: "text-right font-bold", children: lines === null ? '…' : formatMoney(totals.income) }), _jsx("dt", { children: t('stats.out') }), _jsx("dd", { className: "text-right font-bold", children: lines === null ? '…' : `− ${formatMoney(totals.expense)}` }), _jsx("dt", { className: "border-t-2 border-stone-300 pt-1 font-semibold", children: left < 0 ? `⚠️ ${t('stats.short')}` : t('stats.left') }), _jsx("dd", { className: `border-t-2 border-stone-300 pt-1 text-right text-2xl font-bold ${left < 0 ? 'text-red-900' : 'text-emerald-900'}`, children: lines === null ? '…' : formatMoney(Math.abs(left)) })] }), _jsx("p", { className: "text-lg", children: savingsText(rate, totals) }), totals.income === 0 && month === thisMonth && (_jsx(Link, { to: "/ingreso", className: "text-lg font-bold text-emerald-900 underline", children: t('home.addIncome') }))] }), _jsx(UndoToast, { message: message, onUndo: undo && message === undo.message ? runUndo : undefined }), _jsxs("section", { className: "flex flex-col gap-4", children: [_jsx("h2", { className: "text-2xl font-bold", children: t('stats.byCategory') }), lines && visible.length === 0 && _jsx("p", { className: "text-xl", children: t('summary.empty') }), _jsx("ul", { className: "flex flex-col gap-4", children: visible.map((l) => {
                            const b = describeBudget(l);
                            const fill = l.limit !== null ? Math.min(1, l.spent / l.limit) : l.spent / maxSpent;
                            return (_jsx("li", { children: _jsxs(Link, { to: `/presupuesto/${l.categoryId}`, className: "flex flex-col gap-2 rounded-2xl border-2 border-stone-300 bg-white p-4", children: [_jsxs("span", { className: "flex items-baseline justify-between gap-3 text-xl", children: [_jsxs("span", { className: "font-semibold", children: [_jsxs("span", { "aria-hidden": "true", children: [l.icon, " "] }), l.name] }), _jsx("span", { className: "font-bold", children: formatMoney(l.spent) })] }), _jsx("span", { "aria-hidden": "true", className: "relative block h-4 rounded-full bg-stone-200", children: _jsx("span", { className: `absolute inset-y-0 left-0 rounded-full ${b?.bar ?? 'bg-emerald-700'}`, style: { width: `${fill * 100}%` } }) }), b && _jsx("span", { className: `text-lg ${b.textClass}`, children: b.text }), _jsx("span", { className: "text-lg font-bold text-emerald-900 underline", children: l.limit === null ? t('budget.set') : t('budget.change') })] }) }, l.categoryId));
                        }) }), _jsx(BigLink, { to: "/presupuesto", icon: "\uD83C\uDF9A\uFE0F", label: t('summary.setLimits') })] }), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsx("h2", { className: "text-2xl font-bold", children: t('stats.trend') }), _jsx("p", { className: "text-lg text-stone-700", children: t('stats.trendNote') }), _jsx("ul", { className: "flex flex-col gap-2", children: recentTrend.map((m) => (_jsx("li", { children: _jsxs("button", { type: "button", onClick: () => goTo(m.month), "aria-current": m.month === month ? 'true' : undefined, "aria-label": `${monthLabel(m.month)}: te llegó ${formatMoney(m.income)}, gastaste ${formatMoney(m.expense)}`, className: `grid w-full grid-cols-[4.5rem_1fr] items-center gap-x-3 rounded-2xl border-2 px-3 py-2 text-left ${m.month === month ? 'border-emerald-800 bg-emerald-50' : 'border-stone-200 bg-white'}`, children: [_jsx("span", { className: "row-span-2 whitespace-nowrap text-lg font-semibold", children: shortMonthLabel(m.month) }), _jsx(TrendBar, { value: m.income, max: maxTrend, className: "bg-emerald-700" }), _jsx(TrendBar, { value: m.expense, max: maxTrend, className: "bg-amber-800" })] }) }, m.month))) })] }), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsx("h2", { className: "text-2xl font-bold", children: t('stats.movements') }), moves.length === 0 && _jsx("p", { className: "text-xl", children: t('stats.noMovements') }), _jsx("ul", { className: "flex flex-col gap-3", children: moves.map((m) => (_jsxs("li", { className: "flex flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsxs("span", { className: "flex items-baseline justify-between gap-3 text-lg", children: [_jsx("span", { className: "min-w-0 font-semibold [overflow-wrap:anywhere]", children: m.transferAccount ? (_jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: "\uD83D\uDD01 " }), m.amount < 0 ? `Pasaste a ${m.transferAccount}` : `Llegó de ${m.transferAccount}`] })) : (_jsxs(_Fragment, { children: [_jsxs("span", { "aria-hidden": "true", children: [m.icon, " "] }), m.payee ?? m.categoryName ?? '—'] })) }), _jsxs("span", { className: `shrink-0 font-bold ${m.amount > 0 && !m.transferAccount ? 'text-emerald-900' : ''}`, children: [m.amount > 0 ? '+ ' : '− ', formatMoney(Math.abs(m.amount))] })] }), _jsxs("span", { className: "text-stone-700", children: [fullDate(m.date), " \u00B7 ", m.accountName] }), m.fromBill ? (_jsx("span", { className: "text-stone-700", children: t('stats.fromBill') })) : confirmId === m.id ? (_jsxs("span", { role: "group", "aria-label": t('stats.deleteConfirm'), className: "flex flex-col gap-2 rounded-xl bg-red-50 p-3 ring-2 ring-red-700", children: [_jsxs("span", { className: "text-lg font-semibold text-red-900", children: [t('stats.deleteConfirm'), m.transferAccount ? ` También se quita de ${m.transferAccount}.` : ''] }), _jsxs("span", { className: "grid grid-cols-2 gap-2", children: [_jsx("button", { type: "button", onClick: () => remove(m.id), className: "min-h-14 rounded-xl bg-red-800 px-3 text-lg font-bold text-white", children: t('stats.deleteYes') }), _jsx("button", { type: "button", onClick: () => setConfirmId(null), className: "min-h-14 rounded-xl border-2 border-stone-400 bg-white px-3 text-lg font-semibold", children: t('stats.deleteNo') })] })] })) : (_jsxs("button", { type: "button", onClick: () => setConfirmId(m.id), className: "min-h-12 self-start rounded-xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold", children: ["\uD83D\uDDD1\uFE0F ", t('stats.delete')] }))] }, m.id))) })] })] }));
}
function TrendBar({ value, max, className }) {
    return (_jsxs("span", { "aria-hidden": "true", className: "flex items-center gap-2", children: [_jsx("span", { className: "relative block h-3 flex-1 rounded-full bg-stone-100", children: _jsx("span", { className: `absolute inset-y-0 left-0 rounded-full ${className}`, style: { width: `${(value / max) * 100}%` } }) }), _jsx("span", { className: "w-28 shrink-0 text-right text-base tabular-nums", children: formatMoney(value) })] }));
}
function savingsText(rate, totals) {
    if (rate === null) {
        return totals.expense > 0 ? 'Registra lo que te llega para saber cuánto ahorras.' : 'Todavía no hay movimientos en este mes.';
    }
    const pct = Math.round(Math.abs(rate) * 100);
    if (rate < 0)
        return `Gastaste ${pct} % más de lo que te llegó.`;
    if (rate === 0)
        return 'Gastaste todo lo que te llegó.';
    return `Ahorraste ${pct} % de lo que te llegó.`;
}
