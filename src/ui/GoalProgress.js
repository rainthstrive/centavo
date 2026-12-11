import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { formatMoney } from '../money/money';
export function GoalProgress({ goal }) {
    const pct = Math.round(goal.plan.ratio * 100);
    return (_jsxs("div", { className: "flex flex-col gap-2", children: [_jsxs("p", { className: "text-lg", children: ["Llevas ", _jsx("strong", { children: formatMoney(goal.plan.saved) }), " de ", formatMoney(goal.plan.target), " (", pct, " %)"] }), _jsx("div", { role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, "aria-label": `Avance de ${goal.name}`, className: "h-5 rounded-full bg-stone-200", children: _jsx("div", { className: "h-5 rounded-full bg-emerald-700", style: { width: `${pct}%` } }) }), !goal.plan.reached && _jsxs("p", { className: "text-lg text-stone-700", children: ["Te faltan ", formatMoney(goal.plan.remaining)] })] }));
}
