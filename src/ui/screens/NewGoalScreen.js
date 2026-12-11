import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { addMonths } from '../../bills/dates';
import { t } from '../../i18n';
import { parseAmount } from '../../money/money';
import { addGoal } from '../../repos/goals';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { today } from '../useMonth';
const horizons = [1, 2, 3, 5];
export function NewGoalScreen() {
    const db = useDb();
    const navigate = useNavigate();
    const ids = useId();
    const [kind, setKind] = useState(null);
    const [name, setName] = useState('');
    const [amountText, setAmountText] = useState('');
    const [downPct, setDownPct] = useState(10);
    const [closingText, setClosingText] = useState('6');
    const [years, setYears] = useState(3);
    const [errors, setErrors] = useState({});
    function pick(k) {
        setKind(k);
        setName(k === 'home' ? 'Comprar mi casa' : '');
        setErrors({});
    }
    async function save(e) {
        e.preventDefault();
        const amount = parseAmount(amountText);
        const closing = Number(closingText.replace(',', '.'));
        const bad = {
            kind: !kind,
            amount: !amount,
            closing: kind === 'home' && (!Number.isFinite(closing) || closing < 0 || closing > 30 || closingText.trim() === ''),
        };
        setErrors(bad);
        if (bad.kind || bad.amount || bad.closing || !kind || !amount)
            return;
        const now = today();
        const targetDate = years ? addMonths(now, years * 12, Number(now.slice(8))) : null;
        const id = await addGoal(db, kind === 'home'
            ? { kind, name: name || 'Comprar mi casa', homePrice: amount, downPaymentPct: downPct, closingCostsPct: closing, targetDate }
            : { kind, name: name || 'Mi meta', targetAmount: amount, targetDate });
        navigate(`/metas/${id}`);
    }
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('goals.new') }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t('goal.type') }), errors.kind && _jsx("p", { className: "font-semibold text-red-800", children: "Elige para qu\u00E9 quieres ahorrar" }), _jsxs("div", { className: "grid grid-cols-2 gap-3", children: [_jsxs(Choice, { selected: kind === 'home', onClick: () => pick('home'), children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: "\uD83C\uDFE1" }), t('goal.home')] }), _jsxs(Choice, { selected: kind === 'general', onClick: () => pick('general'), children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: "\uD83C\uDFAF" }), t('goal.other')] })] })] }), kind && (_jsxs(_Fragment, { children: [_jsxs("label", { className: "flex flex-col gap-2 text-xl font-semibold", children: [t('goal.name'), _jsx("input", { value: name, onChange: (e) => setName(e.target.value), placeholder: kind === 'general' ? 'Por ejemplo: fondo de emergencia' : undefined, className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal" })] }), _jsx(MoneyInput, { label: kind === 'home' ? t('goal.homePrice') : t('goal.target'), value: amountText, onChange: (v) => {
                            setAmountText(v);
                            setErrors((er) => ({ ...er, amount: false }));
                        }, hint: kind === 'home' ? t('goal.homePriceHint') : undefined, error: errors.amount && t('expense.amountError') }), kind === 'home' && (_jsxs(_Fragment, { children: [_jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t('goal.downPayment') }), _jsx("div", { className: "grid grid-cols-3 gap-3", children: [5, 10, 20].map((p) => (_jsxs(Choice, { selected: downPct === p, onClick: () => setDownPct(p), children: [p, " %"] }, p))) })] }), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-closing`, className: "text-xl font-semibold", children: t('goal.closing') }), _jsx("input", { id: `${ids}-closing`, inputMode: "decimal", value: closingText, onChange: (e) => {
                                            setClosingText(e.target.value);
                                            setErrors((er) => ({ ...er, closing: false }));
                                        }, "aria-describedby": `${ids}-closing-hint`, "aria-invalid": errors.closing || undefined, className: "min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-3xl font-bold" }), _jsx("p", { id: `${ids}-closing-hint`, className: errors.closing ? 'font-semibold text-red-800' : 'text-stone-600', children: errors.closing ? 'Escribe un porcentaje entre 0 y 30' : t('goal.closingHint') })] })] })), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t('goal.when') }), _jsxs("div", { className: "grid grid-cols-2 gap-3", children: [horizons.map((y) => (_jsxs(Choice, { selected: years === y, onClick: () => setYears(y), children: ["En ", y, " ", y === 1 ? 'año' : 'años'] }, y))), _jsx(Choice, { selected: years === null, onClick: () => setYears(null), children: t('goal.noDate') })] })] })] })), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: t('goal.save') })] }));
}
