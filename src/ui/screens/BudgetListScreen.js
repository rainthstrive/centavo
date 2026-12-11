import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { budgetOverview } from '../../repos/budgets';
import { useDb } from '../DbContext';
import { currentMonth } from '../useMonth';
export function BudgetListScreen() {
    const db = useDb();
    const [lines, setLines] = useState([]);
    useEffect(() => {
        // Orden fijo de categorías (no por urgencia) para que sea fácil encontrar cada una.
        budgetOverview(db, currentMonth()).then((l) => setLines([...l].sort((a, b) => a.name.localeCompare(b.name, 'es'))));
    }, [db]);
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('budget.listTitle') }), _jsx("p", { className: "text-xl", children: t('budget.listIntro') }), _jsx("ul", { className: "flex flex-col gap-3", children: lines.map((l) => (_jsx("li", { children: _jsxs(Link, { to: `/presupuesto/${l.categoryId}`, className: "flex min-h-16 items-center justify-between gap-3 rounded-2xl border-2 border-stone-300 bg-white px-4 py-3 text-xl", children: [_jsxs("span", { className: "min-w-0 [overflow-wrap:anywhere]", children: [_jsxs("span", { "aria-hidden": "true", children: [l.icon, " "] }), l.name] }), _jsx("span", { className: l.limit === null ? 'text-stone-600' : 'font-bold', children: l.limit === null ? t('budget.none') : `${formatMoney(l.limit)} al mes` })] }) }, l.categoryId))) })] }));
}
