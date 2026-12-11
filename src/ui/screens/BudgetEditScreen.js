import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { t } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import { budgetFor, removeBudget, setBudget } from '../../repos/budgets';
import { useDb } from '../DbContext';
import { currentMonth } from '../useMonth';
export function BudgetEditScreen() {
    const db = useDb();
    const { categoryId = '' } = useParams();
    const navigate = useNavigate();
    const inputId = useId();
    const month = currentMonth();
    const [line, setLine] = useState(undefined);
    const [text, setText] = useState('');
    const [error, setError] = useState(false);
    useEffect(() => {
        budgetFor(db, categoryId, month).then((l) => {
            setLine(l ?? null);
            if (l?.limit)
                setText((l.limit / 100).toFixed(2));
        });
    }, [db, categoryId, month]);
    function back(message) {
        navigate('/resumen', { state: { budgetChange: { message, categoryId, previous: line?.limit ?? null } } });
    }
    async function save(e) {
        e.preventDefault();
        const amount = parseAmount(text);
        setError(!amount);
        if (!amount)
            return;
        await setBudget(db, categoryId, month, amount);
        back(`${t('budget.saved')}: ${formatMoney(amount)} al mes en ${line?.name ?? ''}`);
    }
    async function remove() {
        await removeBudget(db, categoryId, month);
        back(`${t('budget.removed')} de ${line?.name ?? ''}`);
    }
    if (line === undefined)
        return null;
    if (line === null)
        return _jsx("p", { className: "text-xl", children: "No encontramos esa categor\u00EDa." });
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsxs("h1", { className: "flex items-center gap-3 text-3xl font-bold", children: [_jsx("span", { "aria-hidden": "true", children: line.icon }), line.name] }), _jsxs("p", { className: "text-xl", children: ["Este mes llevas ", _jsx("strong", { children: formatMoney(line.spent) }), "."] }), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsxs("label", { htmlFor: inputId, className: "text-xl font-semibold", children: [t('budget.question'), " ", line.name.toLowerCase(), "?"] }), _jsxs("div", { className: "flex items-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-4 focus-within:border-emerald-800", children: [_jsx("span", { "aria-hidden": "true", className: "text-3xl text-stone-600", children: "$" }), _jsx("input", { id: inputId, inputMode: "decimal", autoComplete: "off", value: text, onChange: (e) => {
                                    setText(e.target.value);
                                    setError(false);
                                }, "aria-describedby": `${inputId}-hint`, "aria-invalid": error || undefined, className: "min-h-16 w-full bg-transparent text-4xl font-bold outline-none" })] }), _jsx("p", { id: `${inputId}-hint`, className: error ? 'font-semibold text-red-800' : 'text-stone-600', children: error ? t('expense.amountError') : t('budget.hint') })] }), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: t('budget.save') }), line.limit !== null && (_jsx("button", { type: "button", onClick: remove, className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: t('budget.remove') }))] }));
}
