import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { longDate } from '../../bills/reminders';
import { syncBillReminders } from '../../bills/sync';
import { t } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts } from '../../repos/accounts';
import { archiveBill, billIcon, getBill, listPayments, payBill, undoPayment, } from '../../repos/bills';
import { describeDue } from '../billStatus';
import { useDb } from '../DbContext';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
export function BillDetailScreen() {
    const db = useDb();
    const { id = '' } = useParams();
    const navigate = useNavigate();
    const amountId = useId();
    const [bill, setBill] = useState(undefined);
    const [payments, setPayments] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [accountId, setAccountId] = useState(null);
    const [amountText, setAmountText] = useState('');
    const [amountError, setAmountError] = useState(false);
    const [lastPaymentId, setLastPaymentId] = useState(null);
    const [message, setMessage] = useState('');
    const [confirmRemove, setConfirmRemove] = useState(false);
    async function load(resetAmount) {
        const b = await getBill(db, id, today());
        setBill(b ?? null);
        setPayments(await listPayments(db, id));
        if (b && resetAmount)
            setAmountText(b.lastAmount ? (b.lastAmount / 100).toFixed(2) : '');
        return b;
    }
    useEffect(() => {
        load(true);
        listAccounts(db).then((list) => {
            setAccounts(list);
            setAccountId((cur) => cur ?? list[0]?.id ?? null);
        });
    }, [db, id]);
    async function pay(e) {
        e.preventDefault();
        const amount = parseAmount(amountText);
        setAmountError(!amount);
        if (!amount || !bill || !accountId)
            return;
        const paymentId = await payBill(db, { billId: bill.id, amount, accountId: bill.accountId ?? accountId, paidDate: today() });
        const next = await load(true);
        setLastPaymentId(paymentId);
        setMessage(`${t('bill.paid')}: ${formatMoney(amount)}. ${t('bill.next')}: ${next ? longDate(next.nextDue) : ''}`);
        await syncBillReminders(db, today());
    }
    async function undo() {
        if (!lastPaymentId)
            return;
        await undoPayment(db, lastPaymentId);
        setLastPaymentId(null);
        setMessage(t('expense.undone'));
        await load(false);
        await syncBillReminders(db, today());
    }
    async function remove() {
        await archiveBill(db, id);
        await syncBillReminders(db, today());
        navigate('/recibos', { state: { archived: id } });
    }
    if (bill === undefined)
        return null;
    if (bill === null)
        return _jsx("p", { className: "text-xl", children: "Este recibo ya no est\u00E1 en tu lista." });
    const due = describeDue(bill.status, bill.days, bill.nextDue);
    const max = Math.max(1, ...payments.map((p) => p.amount));
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsxs("h1", { className: "flex items-center gap-3 text-3xl font-bold", children: [_jsx("span", { "aria-hidden": "true", children: billIcon(bill.kind) }), bill.name] }), _jsxs("p", { className: `flex items-center gap-2 rounded-xl px-4 py-3 text-xl font-semibold ring-2 ${due.className}`, children: [_jsx("span", { "aria-hidden": "true", children: due.icon }), due.text] }), bill.contractNumber && _jsxs("p", { className: "text-lg text-stone-700", children: ["Servicio o contrato: ", bill.contractNumber] }), _jsxs("form", { onSubmit: pay, noValidate: true, "aria-labelledby": `${amountId}-title`, className: "flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsxs("h2", { id: `${amountId}-title`, className: "text-2xl font-bold", children: ["Pagar el recibo del ", longDate(bill.nextDue)] }), _jsx("label", { htmlFor: amountId, className: "text-xl font-semibold", children: t('bill.amount') }), _jsxs("div", { className: "flex items-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-4 focus-within:border-emerald-800", children: [_jsx("span", { "aria-hidden": "true", className: "text-3xl text-stone-600", children: "$" }), _jsx("input", { id: amountId, inputMode: "decimal", autoComplete: "off", value: amountText, onChange: (e) => {
                                    setAmountText(e.target.value);
                                    setAmountError(false);
                                }, "aria-describedby": `${amountId}-hint`, "aria-invalid": amountError || undefined, className: "min-h-16 w-full bg-transparent text-4xl font-bold outline-none" })] }), _jsx("p", { id: `${amountId}-hint`, className: amountError ? 'font-semibold text-red-800' : 'text-stone-600', children: amountError ? t('expense.amountError') : t('bill.amountHint') }), accounts.length > 1 && !bill.accountId && (_jsxs("label", { className: "flex flex-col gap-2 text-xl font-semibold", children: [t('bill.account'), _jsx("select", { value: accountId ?? '', onChange: (e) => setAccountId(e.target.value), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal", children: accounts.map((a) => (_jsx("option", { value: a.id, children: a.name }, a.id))) })] })), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: t('bill.pay') })] }), _jsx(UndoToast, { message: message, onUndo: lastPaymentId ? undo : undefined }), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsx("h2", { className: "text-2xl font-bold", children: t('bill.history') }), payments.length === 0 && _jsx("p", { className: "text-lg", children: t('bill.noHistory') }), _jsx("ul", { className: "flex flex-col gap-3", children: payments.map((p) => (_jsxs("li", { className: "rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsxs("div", { className: "flex items-baseline justify-between gap-3 text-lg", children: [_jsxs("span", { children: ["Recibo del ", longDate(p.dueDate), " ", p.dueDate.slice(0, 4)] }), _jsx("span", { className: "font-bold", children: formatMoney(p.amount) })] }), _jsx("div", { "aria-hidden": "true", className: "mt-2 h-3 rounded-full bg-stone-200", children: _jsx("div", { className: "h-3 rounded-full bg-emerald-700", style: { width: `${(p.amount / max) * 100}%` } }) })] }, p.id))) })] }), _jsx("section", { className: "flex flex-col gap-3 border-t-2 border-stone-200 pt-6", children: !confirmRemove ? (_jsx("button", { type: "button", onClick: () => setConfirmRemove(true), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: t('bill.remove') })) : (_jsxs("div", { role: "group", "aria-label": t('bill.remove'), className: "flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700", children: [_jsx("p", { className: "text-xl font-semibold text-red-900", children: t('bill.removeConfirm') }), _jsx("button", { type: "button", onClick: remove, className: "min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white", children: t('bill.removeYes') }), _jsx("button", { type: "button", onClick: () => setConfirmRemove(false), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: t('bill.removeNo') })] })) })] }));
}
