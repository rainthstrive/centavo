import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { t } from '../../i18n';
import { parseAmount } from '../../money/money';
import { addAccount, archiveAccount, getAccount, listAccounts, updateAccount } from '../../repos/accounts';
import { accountIcon } from '../accountText';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { syncBillReminders } from '../../bills/sync';
import { today as todayIso } from '../useMonth';
import { MoneyInput } from '../MoneyInput';
const types = [
    { type: 'cash', label: 'account.cash' },
    { type: 'debit', label: 'account.debit' },
    { type: 'credit', label: 'account.credit' },
];
const toText = (cents) => (cents === 0 ? '' : String(cents / 100));
/** Alta y cambio de una cuenta. El saldo de hoy se pide en positivo; en tarjetas es lo que se debe. */
export function AccountEditScreen() {
    const db = useDb();
    const navigate = useNavigate();
    const { id } = useParams();
    const nameId = useId();
    const [loaded, setLoaded] = useState(!id);
    const [type, setType] = useState('debit');
    const [name, setName] = useState('');
    const [balanceText, setBalanceText] = useState('');
    const [canRemove, setCanRemove] = useState(false);
    const [confirmRemove, setConfirmRemove] = useState(false);
    const [cutText, setCutText] = useState('');
    const [payText, setPayText] = useState('');
    const [limitText, setLimitText] = useState('');
    const [errors, setErrors] = useState({});
    /** Lo que se movió desde que se creó la cuenta; se respeta al cambiar el saldo de hoy. */
    const [movedSinceOpening, setMoved] = useState(0);
    useEffect(() => {
        if (!id)
            return;
        getAccount(db, id).then((a) => {
            if (!a)
                return navigate('/cuentas', { replace: true });
            setType(a.type);
            setName(a.name);
            setBalanceText(toText(Math.max(0, a.type === 'credit' ? -a.balance : a.balance)));
            setMoved(a.balance - a.openingBalance);
            setCutText(a.statementDay ? String(a.statementDay) : '');
            setPayText(a.paymentDay ? String(a.paymentDay) : '');
            setLimitText(a.creditLimit ? String(a.creditLimit / 100) : '');
            setLoaded(true);
        });
        listAccounts(db).then((list) => setCanRemove(list.length > 1));
    }, [db, id]);
    const isCredit = type === 'credit';
    async function save(e) {
        e.preventDefault();
        const typed = balanceText.trim() === '' ? 0 : parseAmount(balanceText);
        const day = (text) => (text.trim() === '' ? null : Number(text));
        const badDay = (text) => { const d = day(text); return d !== null && (!Number.isInteger(d) || d < 1 || d > 31); };
        const limit = limitText.trim() === '' ? null : parseAmount(limitText);
        const bad = {
            name: !name.trim(),
            balance: typed === null,
            cut: isCredit && badDay(cutText),
            pay: isCredit && badDay(payText),
            limit: isCredit && limitText.trim() !== '' && limit === null,
        };
        setErrors(bad);
        if (Object.values(bad).some(Boolean) || typed === null)
            return;
        const today = isCredit ? -typed : typed;
        const input = {
            name,
            type,
            openingBalance: today - movedSinceOpening,
            statementDay: day(cutText),
            paymentDay: day(payText),
            creditLimit: limit,
        };
        if (id)
            await updateAccount(db, id, input);
        else
            await addAccount(db, input);
        // Con fechas de tarjeta, pedimos permiso para avisar antes de la fecha límite.
        void syncBillReminders(db, todayIso(), isCredit && !!input.statementDay && !!input.paymentDay);
        navigate('/cuentas', { state: { saved: `${t('account.saved')}: ${name.trim()}` } });
    }
    async function remove() {
        if (!id)
            return;
        await archiveAccount(db, id);
        navigate('/cuentas', { state: { archived: id } });
    }
    if (!loaded)
        return null;
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t(id ? 'account.editTitle' : 'account.newTitle') }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t('account.type') }), types.map((o) => (_jsxs(Choice, { selected: type === o.type, onClick: () => setType(o.type), children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: accountIcon[o.type] }), t(o.label)] }, o.type)))] }), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: nameId, className: "text-xl font-semibold", children: t('account.name') }), _jsx("input", { id: nameId, value: name, onChange: (e) => {
                            setName(e.target.value);
                            setErrors((er) => ({ ...er, name: false }));
                        }, "aria-describedby": `${nameId}-hint`, "aria-invalid": errors.name || undefined, className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl outline-none focus:border-emerald-800" }), _jsx("p", { id: `${nameId}-hint`, className: errors.name ? 'font-semibold text-red-800' : 'text-stone-600', children: errors.name ? t('account.nameError') : t('account.nameHint') })] }), _jsx(MoneyInput, { label: t(isCredit ? 'account.debt' : 'account.balance'), value: balanceText, onChange: (v) => {
                    setBalanceText(v);
                    setErrors((er) => ({ ...er, balance: false }));
                }, hint: t('account.balanceHint'), error: errors.balance && t('account.balanceError'), size: "normal" }), isCredit && (_jsxs("section", { className: "flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsx("p", { className: "text-lg", children: "Con estos datos te decimos cu\u00E1nto pagar para no generar intereses y te avisamos antes de la fecha l\u00EDmite. Vienen en tu estado de cuenta." }), _jsx(DayInput, { label: "D\u00EDa de corte", value: cutText, onChange: (v) => { setCutText(v); setErrors((er) => ({ ...er, cut: false })); }, error: errors.cut }), _jsx(DayInput, { label: "D\u00EDa l\u00EDmite de pago", value: payText, onChange: (v) => { setPayText(v); setErrors((er) => ({ ...er, pay: false })); }, error: errors.pay }), _jsx(MoneyInput, { label: "L\u00EDmite de cr\u00E9dito (si quieres)", value: limitText, onChange: (v) => { setLimitText(v); setErrors((er) => ({ ...er, limit: false })); }, error: errors.limit && 'Escribe una cantidad o déjalo vacío', size: "normal" })] })), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: t('account.save') }), id && (_jsx("section", { className: "flex flex-col gap-3 border-t-2 border-stone-200 pt-6", children: !canRemove ? (_jsx("p", { className: "text-lg text-stone-700", children: t('account.lastOne') })) : !confirmRemove ? (_jsx("button", { type: "button", onClick: () => setConfirmRemove(true), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: t('account.remove') })) : (_jsxs("div", { role: "group", "aria-label": t('account.remove'), className: "flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700", children: [_jsx("p", { className: "text-xl font-semibold text-red-900", children: t('account.removeConfirm') }), _jsx("button", { type: "button", onClick: remove, className: "min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white", children: t('account.removeYes') }), _jsx("button", { type: "button", onClick: () => setConfirmRemove(false), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: t('account.removeNo') })] })) }))] }));
}
function DayInput({ label, value, onChange, error }) {
    const id = useId();
    return (_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: id, className: "text-xl font-semibold", children: label }), _jsx("input", { id: id, inputMode: "numeric", value: value, onChange: (e) => onChange(e.target.value), "aria-invalid": error || undefined, "aria-describedby": `${id}-hint`, className: "min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl outline-none focus:border-emerald-800" }), _jsx("p", { id: `${id}-hint`, className: error ? 'font-semibold text-red-800' : 'text-stone-600', children: error ? 'Escribe un día del 1 al 31' : 'Solo el día, del 1 al 31.' })] }));
}
