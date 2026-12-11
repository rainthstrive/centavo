import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { parseAmount } from '../../money/money';
import { addDeduction } from '../../repos/taxes';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { deductionKinds, kindInfo, tuitionLevels, useTaxYear } from '../taxText';
import { today } from '../useMonth';
export function TaxDeductionScreen() {
    const db = useDb();
    const navigate = useNavigate();
    const year = useTaxYear();
    const ids = useId();
    const now = today();
    const [kind, setKind] = useState(null);
    const [amountText, setAmountText] = useState('');
    const [date, setDate] = useState(now.startsWith(String(year)) ? now : `${year}-12-31`);
    const [description, setDescription] = useState('');
    const [paidCash, setPaidCash] = useState(false);
    const [student, setStudent] = useState('');
    const [level, setLevel] = useState(null);
    const [errors, setErrors] = useState({});
    async function save(e) {
        e.preventDefault();
        const amount = parseAmount(amountText);
        const bad = {
            kind: !kind,
            amount: !amount,
            date: !date.startsWith(String(year)),
            level: kind === 'tuition' && !level,
        };
        setErrors(bad);
        if (Object.values(bad).some(Boolean) || !kind || !amount)
            return;
        await addDeduction(db, {
            kind,
            amount,
            date,
            description,
            paidCash: kind === 'medical' && paidCash,
            student: kind === 'tuition' ? student : undefined,
            level: kind === 'tuition' ? level : undefined,
        });
        navigate(`/impuestos?anio=${year}`);
    }
    const input = 'min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl outline-none focus:border-emerald-800';
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsxs("h1", { className: "text-3xl font-bold", children: ["Gasto deducible de ", year] }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: "\u00BFQu\u00E9 pagaste?" }), errors.kind && _jsx("p", { className: "font-semibold text-red-800", children: "Elige qu\u00E9 pagaste" }), deductionKinds.map((d) => (_jsxs(Choice, { selected: kind === d.kind, onClick: () => { setKind(d.kind); setErrors((er) => ({ ...er, kind: false })); }, children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: d.icon }), _jsx("span", { className: "min-w-0 flex-1 text-left [overflow-wrap:anywhere]", children: d.label })] }, d.kind)))] }), kind && _jsxs("p", { className: "rounded-2xl bg-sky-50 p-4 text-lg ring-2 ring-sky-700", children: ["\u2139\uFE0F ", kindInfo(kind).hint] }), _jsx(MoneyInput, { label: "\u00BFCu\u00E1nto pagaste?", value: amountText, onChange: (v) => { setAmountText(v); setErrors((er) => ({ ...er, amount: false })); }, hint: "El total de la factura.", error: errors.amount && 'Escribe una cantidad mayor a cero, por ejemplo 850', size: "normal" }), kind === 'medical' && (_jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: "\u00BFC\u00F3mo lo pagaste?" }), _jsxs("div", { className: "grid grid-cols-2 gap-3", children: [_jsx(Choice, { selected: !paidCash, onClick: () => setPaidCash(false), children: "\uD83D\uDCB3 Tarjeta o transferencia" }), _jsx(Choice, { selected: paidCash, onClick: () => setPaidCash(true), children: "\uD83D\uDCB5 Efectivo" })] }), paidCash && _jsx("p", { className: "font-semibold text-red-900", children: "\u26A0\uFE0F Pagado en efectivo no se puede deducir. Lo guardamos para que lo tengas, pero no cuenta." })] })), kind === 'tuition' && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-st`, className: "text-xl font-semibold", children: "Nombre del alumno" }), _jsx("input", { id: `${ids}-st`, value: student, onChange: (e) => setStudent(e.target.value), className: input })] }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: "\u00BFEn qu\u00E9 nivel?" }), errors.level && _jsx("p", { className: "font-semibold text-red-800", children: "Elige el nivel" }), _jsx("div", { className: "grid grid-cols-2 gap-3", children: tuitionLevels.map((l) => (_jsx(Choice, { selected: level === l.level, onClick: () => { setLevel(l.level); setErrors((er) => ({ ...er, level: false })); }, children: l.label }, l.level))) })] })] })), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-date`, className: "text-xl font-semibold", children: "\u00BFCu\u00E1ndo lo pagaste?" }), _jsx("input", { id: `${ids}-date`, type: "date", min: `${year}-01-01`, max: `${year}-12-31`, value: date, onChange: (e) => { setDate(e.target.value); setErrors((er) => ({ ...er, date: false })); }, "aria-invalid": errors.date || undefined, className: input }), errors.date && _jsxs("p", { className: "font-semibold text-red-800", children: ["Elige una fecha de ", year] })] }), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-desc`, className: "text-xl font-semibold", children: "Nota (si quieres)" }), _jsx("input", { id: `${ids}-desc`, value: description, onChange: (e) => setDescription(e.target.value), placeholder: "Por ejemplo: Dentista Dra. L\u00F3pez", className: input })] }), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: "Guardar" })] }));
}
