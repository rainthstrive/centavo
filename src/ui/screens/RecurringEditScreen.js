import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts } from '../../repos/accounts';
import { listCategories } from '../../repos/categories';
import { addRecurring, deleteRecurring, getRecurring, setRecurringActive, updateRecurring, } from '../../repos/recurring';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { today } from '../useMonth';
/** Alta y cambio de un pago o ingreso fijo. Pregunta lo mínimo: qué, cuánto, en qué y cuándo. */
export function RecurringEditScreen() {
    const db = useDb();
    const navigate = useNavigate();
    const { id } = useParams();
    const ids = useId();
    const [existing, setExisting] = useState(null);
    const [kind, setKind] = useState('expense');
    const [name, setName] = useState('');
    const [amountText, setAmountText] = useState('');
    const [categoryId, setCategoryId] = useState(null);
    const [accountId, setAccountId] = useState(null);
    const [frequency, setFrequency] = useState('monthly');
    const [dayText, setDayText] = useState('');
    const [categories, setCategories] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [errors, setErrors] = useState({});
    const [confirmRemove, setConfirmRemove] = useState(false);
    useEffect(() => {
        listAccounts(db).then((list) => {
            setAccounts(list);
            setAccountId((current) => current ?? list[0]?.id ?? null);
        });
        if (!id)
            return;
        getRecurring(db, id).then((r) => {
            if (!r)
                return;
            setExisting(r);
            setKind(r.kind);
            setName(r.name);
            setAmountText((r.amount / 100).toFixed(2).replace(/\.00$/, ''));
            setCategoryId(r.categoryId);
            setAccountId(r.accountId);
            setFrequency(r.frequency);
            setDayText(r.frequency === 'monthly' ? String(r.day) : '');
        });
    }, [db, id]);
    useEffect(() => {
        listCategories(db, kind).then(setCategories);
    }, [db, kind]);
    function pickKind(k) {
        if (k === kind)
            return;
        setKind(k);
        setCategoryId(null);
        if (k === 'income')
            setFrequency('biweekly');
    }
    async function save(e) {
        e.preventDefault();
        const amount = parseAmount(amountText);
        const day = Number(dayText);
        const bad = {
            name: !name.trim(),
            amount: !amount,
            category: !categoryId,
            day: frequency === 'monthly' && (!Number.isInteger(day) || day < 1 || day > 31),
        };
        setErrors(bad);
        if (bad.name || bad.amount || bad.category || bad.day || !amount || !categoryId || !accountId)
            return;
        const input = { kind, name, amount, accountId, categoryId, frequency, day: frequency === 'monthly' ? day : 0 };
        if (existing)
            await updateRecurring(db, existing.id, input, today());
        else
            await addRecurring(db, input, today());
        navigate('/fijos', { state: { saved: `Guardado: ${name.trim()}, ${formatMoney(amount)}.` } });
    }
    async function togglePause() {
        if (!existing)
            return;
        await setRecurringActive(db, existing.id, !existing.active, today());
        navigate('/fijos', {
            state: { saved: existing.active ? `${existing.name} quedó en pausa.` : `${existing.name} se vuelve a anotar desde hoy.` },
        });
    }
    async function remove() {
        if (!existing)
            return;
        await deleteRecurring(db, existing.id);
        navigate('/fijos', { state: { saved: `Quitamos ${existing.name}. Lo que ya estaba anotado se queda.` } });
    }
    const input = 'min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal';
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: existing ? 'Cambiar pago o ingreso fijo' : 'Nuevo pago o ingreso fijo' }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: "\u00BFEs dinero que sale o que entra?" }), _jsxs("div", { className: "grid grid-cols-2 gap-3", children: [_jsxs(Choice, { selected: kind === 'expense', onClick: () => pickKind('expense'), children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: "\u2796" }), " Sale (un pago)"] }), _jsxs(Choice, { selected: kind === 'income', onClick: () => pickKind('income'), children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: "\u2795" }), " Entra (un ingreso)"] })] })] }), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-name`, className: "text-xl font-semibold", children: "\u00BFC\u00F3mo le llamas?" }), _jsx("input", { id: `${ids}-name`, value: name, onChange: (e) => {
                            setName(e.target.value);
                            setErrors((er) => ({ ...er, name: false }));
                        }, "aria-describedby": `${ids}-name-hint`, "aria-invalid": errors.name || undefined, autoComplete: "off", className: input }), _jsx("p", { id: `${ids}-name-hint`, className: errors.name ? 'font-semibold text-red-800' : 'text-stone-600', children: errors.name ? 'Escribe un nombre' : kind === 'income' ? 'Por ejemplo: Nómina' : 'Por ejemplo: Renta o Netflix' })] }), _jsx(MoneyInput, { label: "\u00BFDe cu\u00E1nto es?", value: amountText, onChange: (v) => {
                    setAmountText(v);
                    setErrors((er) => ({ ...er, amount: false }));
                }, hint: "Escribe la cantidad, por ejemplo 7500", error: errors.amount && 'Escribe una cantidad mayor a cero' }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: kind === 'income' ? '¿Qué tipo de ingreso es?' : '¿En qué se va?' }), errors.category && _jsx("p", { className: "font-semibold text-red-800", children: "Elige una opci\u00F3n" }), _jsx("div", { className: "grid grid-cols-2 gap-3", children: categories.map((c) => (_jsxs(Choice, { selected: c.id === categoryId, onClick: () => {
                                setCategoryId(c.id);
                                setErrors((er) => ({ ...er, category: false }));
                            }, children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: c.icon }), _jsx("span", { className: "min-w-0 flex-1 text-left hyphens-auto [overflow-wrap:anywhere]", children: c.name })] }, c.id))) })] }), accounts.length > 1 && (_jsxs("label", { className: "flex flex-col gap-2 text-xl font-semibold", children: [kind === 'income' ? '¿A qué cuenta llega?' : '¿De qué cuenta sale?', _jsx("select", { value: accountId ?? '', onChange: (e) => setAccountId(e.target.value), className: input, children: accounts.map((a) => (_jsx("option", { value: a.id, children: a.name }, a.id))) })] })), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: "\u00BFCada cu\u00E1ndo?" }), _jsxs("div", { className: "grid grid-cols-2 gap-3", children: [_jsx(Choice, { selected: frequency === 'monthly', onClick: () => setFrequency('monthly'), children: "Cada mes" }), _jsx(Choice, { selected: frequency === 'biweekly', onClick: () => setFrequency('biweekly'), children: "Cada quincena" })] }), frequency === 'biweekly' && _jsx("p", { className: "text-lg text-stone-700", children: "Se anota el 15 y el \u00FAltimo d\u00EDa de cada mes." })] }), frequency === 'monthly' && (_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-day`, className: "text-xl font-semibold", children: "\u00BFQu\u00E9 d\u00EDa del mes?" }), _jsx("input", { id: `${ids}-day`, inputMode: "numeric", value: dayText, onChange: (e) => {
                            setDayText(e.target.value.replace(/\D/g, '').slice(0, 2));
                            setErrors((er) => ({ ...er, day: false }));
                        }, "aria-describedby": `${ids}-day-hint`, "aria-invalid": errors.day || undefined, className: "min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-3xl font-bold" }), _jsx("p", { id: `${ids}-day-hint`, className: errors.day ? 'font-semibold text-red-800' : 'text-stone-600', children: errors.day ? 'Escribe un día del 1 al 31' : 'Del 1 al 31. Si el mes es más corto, se anota el último día.' })] })), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: "Guardar" }), existing && (_jsxs("section", { className: "flex flex-col gap-3 border-t-2 border-stone-200 pt-6", children: [_jsx("button", { type: "button", onClick: togglePause, className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: existing.active ? '⏸️ Pausar (no anotar por ahora)' : '▶️ Volver a anotarlo' }), !confirmRemove ? (_jsx("button", { type: "button", onClick: () => setConfirmRemove(true), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: "\uD83D\uDDD1\uFE0F Quitar" })) : (_jsxs("div", { role: "group", "aria-label": "Quitar", className: "flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700", children: [_jsxs("p", { className: "text-xl font-semibold text-red-900", children: ["\u00BFQuitar ", existing.name, "? Ya no se anotar\u00E1. Lo que ya est\u00E1 anotado se queda."] }), _jsx("button", { type: "button", onClick: remove, className: "min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white", children: "S\u00ED, quitar" }), _jsx("button", { type: "button", onClick: () => setConfirmRemove(false), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: "No, dejarlo" })] }))] }))] }));
}
