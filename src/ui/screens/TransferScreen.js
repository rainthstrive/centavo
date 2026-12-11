import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts } from '../../repos/accounts';
import { addTransfer, deleteTransfer } from '../../repos/transactions';
import { BigLink } from '../BigButton';
import { accountIcon, describeBalance } from '../accountText';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
import { syncBillReminders } from '../../bills/sync';
/**
 * Pasar dinero de una cuenta a otra: sacar del cajero, pagar la tarjeta desde el banco,
 * apartar en otra cuenta. No es gasto ni ingreso, solo cambia de lugar.
 */
export function TransferScreen() {
    const db = useDb();
    const [params] = useSearchParams();
    const [accounts, setAccounts] = useState(null);
    const [amountText, setAmountText] = useState('');
    const [from, setFrom] = useState(params.get('de'));
    const [to, setTo] = useState(params.get('a'));
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState('');
    const [lastId, setLastId] = useState(null);
    async function load() {
        setAccounts(await listAccounts(db));
    }
    useEffect(() => {
        load();
    }, [db]);
    async function save(e) {
        e.preventDefault();
        const amount = parseAmount(amountText);
        const bad = { amount: !amount, from: !from, to: !to || to === from };
        setErrors(bad);
        if (!amount || !from || !to || bad.to)
            return;
        const id = await addTransfer(db, { fromAccountId: from, toAccountId: to, amount, date: today() });
        const name = (id) => accounts?.find((a) => a.id === id)?.name ?? '';
        setLastId(id);
        setMessage(`Listo: pasaste ${formatMoney(amount)} de ${name(from)} a ${name(to)}.`);
        setAmountText('');
        void syncBillReminders(db, today());
        await load();
    }
    async function undo() {
        if (!lastId)
            return;
        await deleteTransfer(db, lastId);
        setLastId(null);
        setMessage('Listo, lo quitamos');
        await load();
    }
    if (!accounts)
        return null;
    if (accounts.length < 2) {
        return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: "Pasar dinero entre cuentas" }), _jsx("p", { className: "text-xl", children: "Para pasar dinero necesitas al menos dos cuentas, por ejemplo tu efectivo y tu cuenta de banco." }), _jsx(BigLink, { to: "/cuentas/nueva", icon: "\u2795", label: "Agregar una cuenta", primary: true })] }));
    }
    const list = (selected, pick, disabled) => accounts.map((a) => (_jsxs(Choice, { selected: selected === a.id, onClick: () => pick(a.id), children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: accountIcon[a.type] }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col text-left", children: [_jsx("span", { className: "[overflow-wrap:anywhere]", children: a.name }), _jsx("span", { className: "text-base font-normal text-stone-700", children: describeBalance(a).text })] }), disabled === a.id && _jsx("span", { className: "text-base font-normal text-stone-600", children: "(sale de aqu\u00ED)" })] }, a.id)));
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: "Pasar dinero entre cuentas" }), _jsx("p", { className: "text-lg text-stone-700", children: "Por ejemplo, cuando sacas del cajero o pagas tu tarjeta desde el banco. No cuenta como gasto: el dinero solo cambia de lugar." }), _jsx(MoneyInput, { label: "\u00BFCu\u00E1nto dinero?", value: amountText, onChange: (v) => { setAmountText(v); setErrors((er) => ({ ...er, amount: false })); }, error: errors.amount && 'Escribe una cantidad mayor a cero, por ejemplo 500' }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: "\u00BFDe d\u00F3nde sale?" }), errors.from && _jsx("p", { className: "font-semibold text-red-800", children: "Elige de qu\u00E9 cuenta sale el dinero" }), list(from, (id) => { setFrom(id); setErrors((er) => ({ ...er, from: false, to: false })); })] }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: "\u00BFA d\u00F3nde va?" }), errors.to && _jsx("p", { className: "font-semibold text-red-800", children: "Elige otra cuenta, distinta de donde sale" }), list(to, (id) => { setTo(id); setErrors((er) => ({ ...er, to: false })); }, from)] }), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: "Pasar el dinero" }), _jsx(UndoToast, { message: message, onUndo: lastId ? undo : undefined })] }));
}
