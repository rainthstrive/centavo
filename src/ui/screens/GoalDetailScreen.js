import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { mortgagePayment } from '../../goals/calc';
import { t } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import { archiveGoal, contribute, getGoal, listContributions, setInfonavitBalance, undoContribution, } from '../../repos/goals';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { GoalProgress } from '../GoalProgress';
import { fullDate, goalAdvice, toneClass } from '../goalText';
import { MoneyInput } from '../MoneyInput';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
const toText = (cents) => (cents ? (cents / 100).toFixed(2) : '');
export function GoalDetailScreen() {
    const db = useDb();
    const { id = '' } = useParams();
    const navigate = useNavigate();
    const [goal, setGoal] = useState(undefined);
    const [moves, setMoves] = useState([]);
    const [amountText, setAmountText] = useState('');
    const [amountError, setAmountError] = useState(false);
    const [last, setLast] = useState(null);
    const [message, setMessage] = useState('');
    const [confirmRemove, setConfirmRemove] = useState(false);
    async function load() {
        const g = await getGoal(db, id, today());
        setGoal(g ?? null);
        setMoves(await listContributions(db, id));
        return g;
    }
    useEffect(() => {
        load();
    }, [db, id]);
    async function move(sign) {
        const amount = parseAmount(amountText);
        if (!amount) {
            setAmountError(t('expense.amountError'));
            return;
        }
        try {
            const moveId = await contribute(db, id, sign * amount, today());
            setLast(moveId);
            setAmountText('');
            const g = await load();
            setMessage(`${sign > 0 ? 'Apartaste' : 'Sacaste'} ${formatMoney(amount)}. ${g ? `Llevas ${formatMoney(g.plan.saved)}.` : ''}${g?.plan.reached && sign > 0 ? ' 🎉 ¡Lo lograste!' : ''}`);
        }
        catch (err) {
            setAmountError(err instanceof Error ? err.message : String(err));
        }
    }
    async function undo() {
        if (!last)
            return;
        await undoContribution(db, last);
        setLast(null);
        setMessage(t('expense.undone'));
        await load();
    }
    async function remove() {
        await archiveGoal(db, id);
        navigate('/metas', { state: { archived: id } });
    }
    if (goal === undefined)
        return null;
    if (goal === null)
        return _jsx("p", { className: "text-xl", children: "Esta meta ya no est\u00E1 en tu lista." });
    const advice = goalAdvice(goal);
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsxs("h1", { className: "flex items-center gap-3 text-3xl font-bold", children: [_jsx("span", { "aria-hidden": "true", children: goal.icon }), goal.name] }), _jsxs("section", { className: "flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsx(GoalProgress, { goal: goal }), _jsx("p", { className: `rounded-xl px-3 py-2 text-lg font-semibold ring-2 ${toneClass[advice.tone]}`, children: advice.text })] }), _jsxs("section", { "aria-label": "Apartar o sacar dinero", className: "flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsx(MoneyInput, { label: t('goal.amount'), value: amountText, onChange: (v) => {
                            setAmountText(v);
                            setAmountError(false);
                        }, error: amountError }), _jsxs("div", { className: "grid grid-cols-2 gap-3", children: [_jsxs("button", { type: "button", onClick: () => move(1), className: "min-h-16 rounded-2xl bg-emerald-800 px-3 text-xl font-bold text-white", children: ["\u2795 ", t('goal.add')] }), _jsxs("button", { type: "button", onClick: () => move(-1), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-3 text-xl font-bold", children: ["\u2796 ", t('goal.withdraw')] })] })] }), _jsx(UndoToast, { message: message, onUndo: last ? undo : undefined }), goal.home && _jsx(HomeSection, { goal: goal, onChange: load }), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsx("h2", { className: "text-2xl font-bold", children: t('goal.history') }), moves.length === 0 && _jsx("p", { className: "text-lg", children: t('goal.noHistory') }), _jsx("ul", { className: "flex flex-col gap-2", children: moves.map((m) => (_jsxs("li", { className: "flex items-baseline justify-between gap-3 rounded-2xl bg-white p-4 text-lg ring-1 ring-stone-200", children: [_jsxs("span", { children: [m.amount > 0 ? 'Apartaste' : 'Sacaste', " el ", fullDate(m.date)] }), _jsxs("span", { className: `font-bold ${m.amount < 0 ? 'text-red-900' : ''}`, children: [m.amount < 0 ? '−' : '+', formatMoney(Math.abs(m.amount))] })] }, m.id))) })] }), _jsx("section", { className: "flex flex-col gap-3 border-t-2 border-stone-200 pt-6", children: !confirmRemove ? (_jsx("button", { type: "button", onClick: () => setConfirmRemove(true), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: t('goal.remove') })) : (_jsxs("div", { role: "group", "aria-label": t('goal.remove'), className: "flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700", children: [_jsx("p", { className: "text-xl font-semibold text-red-900", children: t('goal.removeConfirm') }), _jsx("button", { type: "button", onClick: remove, className: "min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white", children: t('goal.removeYes') }), _jsx("button", { type: "button", onClick: () => setConfirmRemove(false), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: t('goal.removeNo') })] })) })] }));
}
/** Desglose de la meta de casa, saldo Infonavit y simulador de crédito. */
function HomeSection({ goal, onChange }) {
    const db = useDb();
    const ids = useId();
    const home = goal.home;
    const [infonavitText, setInfonavitText] = useState(toText(goal.infonavit));
    const [infonavitMsg, setInfonavitMsg] = useState('');
    const [loanText, setLoanText] = useState(toText(home.loan));
    const [rateText, setRateText] = useState('');
    const [years, setYears] = useState(20);
    const [incomeText, setIncomeText] = useState('');
    async function saveInfonavit() {
        const amount = infonavitText.trim() === '' ? 0 : parseAmount(infonavitText);
        if (amount === null) {
            setInfonavitMsg('Escribe una cantidad, por ejemplo 85000');
            return;
        }
        await setInfonavitBalance(db, goal.id, amount);
        await onChange();
        setInfonavitMsg(`Guardamos tu saldo de Infonavit: ${formatMoney(amount)}`);
    }
    const loan = parseAmount(loanText);
    const rate = Number(rateText.replace(',', '.'));
    const income = parseAmount(incomeText);
    const payment = loan && rateText.trim() !== '' && Number.isFinite(rate) && rate >= 0 && rate < 100 ? mortgagePayment(loan, rate, years) : null;
    const share = payment && income ? Math.round((payment / income) * 100) : null;
    return (_jsxs(_Fragment, { children: [_jsxs("section", { className: "flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsx("h2", { className: "text-2xl font-bold", children: "Cu\u00E1nto necesitas juntar" }), _jsxs("dl", { className: "flex flex-col gap-2 text-lg", children: [_jsxs("div", { className: "flex justify-between gap-3", children: [_jsx("dt", { children: "Precio de la casa" }), _jsx("dd", { className: "font-bold", children: formatMoney(home.price) })] }), _jsxs("div", { className: "flex justify-between gap-3", children: [_jsxs("dt", { children: ["Enganche (", home.downPaymentPct, " %)"] }), _jsx("dd", { className: "font-bold", children: formatMoney(home.downPayment) })] }), _jsxs("div", { className: "flex justify-between gap-3", children: [_jsxs("dt", { children: ["Escrituraci\u00F3n y aval\u00FAo (", home.closingCostsPct, " %)"] }), _jsx("dd", { className: "font-bold", children: formatMoney(home.closingCosts) })] }), _jsxs("div", { className: "flex justify-between gap-3 border-t-2 border-stone-200 pt-2", children: [_jsx("dt", { className: "font-bold", children: "Total a juntar" }), _jsx("dd", { className: "font-bold", children: formatMoney(goal.plan.target) })] }), _jsxs("div", { className: "flex justify-between gap-3 text-stone-700", children: [_jsx("dt", { children: "Lo que pedir\u00EDas prestado" }), _jsx("dd", { children: formatMoney(home.loan) })] })] })] }), _jsxs("section", { className: "flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsx(MoneyInput, { label: t('goal.infonavit'), value: infonavitText, onChange: setInfonavitText, hint: t('goal.infonavitHint'), size: "normal" }), _jsx("button", { type: "button", onClick: saveInfonavit, className: "min-h-16 rounded-2xl border-2 border-emerald-800 bg-white px-5 text-xl font-bold text-emerald-900", children: t('goal.infonavitSave') }), _jsx("p", { "aria-live": "polite", className: "text-lg font-semibold", children: infonavitMsg })] }), _jsxs("section", { className: "flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsx("h2", { className: "text-2xl font-bold", children: t('goal.simulator') }), _jsx(MoneyInput, { label: t('goal.loan'), value: loanText, onChange: setLoanText, size: "normal" }), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-rate`, className: "text-xl font-semibold", children: t('goal.rate') }), _jsx("input", { id: `${ids}-rate`, inputMode: "decimal", value: rateText, onChange: (e) => setRateText(e.target.value), "aria-describedby": `${ids}-rate-hint`, className: "min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl font-bold" }), _jsx("p", { id: `${ids}-rate-hint`, className: "text-stone-600", children: t('goal.rateHint') })] }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t('goal.years') }), _jsx("div", { className: "grid grid-cols-4 gap-2", children: [10, 15, 20, 30].map((y) => (_jsxs(Choice, { selected: years === y, onClick: () => setYears(y), children: [y, " a\u00F1os"] }, y))) })] }), _jsx(MoneyInput, { label: t('goal.income'), value: incomeText, onChange: setIncomeText, size: "normal" }), _jsx("div", { "aria-live": "polite", className: "rounded-xl bg-stone-100 p-4 text-lg", children: payment === null ? (_jsx("p", { children: "Escribe la tasa de inter\u00E9s para ver tu pago al mes." })) : (_jsxs(_Fragment, { children: [_jsxs("p", { className: "text-xl", children: ["Pagar\u00EDas unos ", _jsx("strong", { children: formatMoney(payment) }), " al mes durante ", years, " a\u00F1os."] }), share !== null && (_jsxs("p", { className: share > 35 ? 'font-bold text-amber-950' : '', children: [share > 35 ? '⚠️ ' : '', "Es el ", share, " % de tu ingreso mensual."] })), _jsx("p", { className: "mt-2 text-base text-stone-700", children: t('goal.simNote') })] })) })] })] }));
}
