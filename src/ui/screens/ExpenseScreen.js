import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts } from '../../repos/accounts';
import { listCategories } from '../../repos/categories';
import { addExpense, addIncome, deleteTransaction } from '../../repos/transactions';
import { budgetFor } from '../../repos/budgets';
import { MSI_OPTIONS, setMsi } from '../../repos/cards';
import { Choice } from '../Choice';
import { budgetAlert } from '../budgetText';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
import { syncBillReminders } from '../../bills/sync';
const text = {
    expense: {
        title: 'expense.title',
        amount: 'expense.amount',
        category: 'expense.category',
        categoryError: 'expense.categoryError',
        account: 'expense.account',
        save: 'expense.save',
        saved: 'expense.saved',
    },
    income: {
        title: 'income.title',
        amount: 'income.amount',
        category: 'income.category',
        categoryError: 'income.categoryError',
        account: 'income.account',
        save: 'income.save',
        saved: 'income.saved',
    },
};
export const ExpenseScreen = () => _jsx(MovementScreen, { kind: "expense" });
export const IncomeScreen = () => _jsx(MovementScreen, { kind: "income" });
/**
 * Registrar un gasto o un ingreso en una sola pantalla: cuánto, en qué
 * y (si hay más de una) en qué cuenta. Siempre se puede deshacer.
 */
function MovementScreen({ kind }) {
    const db = useDb();
    const k = text[kind];
    const [categories, setCategories] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [amountText, setAmountText] = useState('');
    const [categoryId, setCategoryId] = useState(null);
    const [accountId, setAccountId] = useState(null);
    const [errors, setErrors] = useState({});
    const [msiMonths, setMsiMonths] = useState(null);
    const [lastSaved, setLastSaved] = useState(null);
    const [message, setMessage] = useState('');
    useEffect(() => {
        listCategories(db, kind).then(setCategories);
        listAccounts(db).then((list) => {
            setAccounts(list);
            setAccountId((current) => current ?? list[0]?.id ?? null);
        });
    }, [db, kind]);
    const isCredit = accounts.find((a) => a.id === accountId)?.type === 'credit';
    async function save(e) {
        e.preventDefault();
        const amount = parseAmount(amountText);
        setErrors({ amount: !amount, category: !categoryId });
        if (!amount || !categoryId || !accountId)
            return;
        const date = today();
        const movement = { accountId, categoryId, amount, date };
        const id = kind === 'expense' ? await addExpense(db, movement) : await addIncome(db, movement);
        const months = kind === 'expense' && isCredit ? msiMonths : null;
        if (months)
            await setMsi(db, id, months);
        const alert = kind === 'expense' ? budgetAlert(await budgetFor(db, categoryId, date.slice(0, 7))) : null;
        setLastSaved(id);
        setMessage(`${t(k.saved)}: ${formatMoney(amount)}${months ? ` a ${months} meses sin intereses` : ''}.${alert ? ` ${alert}` : ''}`);
        setAmountText('');
        setCategoryId(null);
        setMsiMonths(null);
        if (isCredit)
            void syncBillReminders(db, date);
    }
    async function undo() {
        if (!lastSaved)
            return;
        await deleteTransaction(db, lastSaved);
        setLastSaved(null);
        setMessage(t('expense.undone'));
    }
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t(k.title) }), _jsx(MoneyInput, { label: t(k.amount), value: amountText, onChange: (v) => {
                    setAmountText(v);
                    setErrors((er) => ({ ...er, amount: false }));
                }, hint: t('expense.amountHint'), error: errors.amount && t('expense.amountError') }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t(k.category) }), errors.category && _jsx("p", { className: "font-semibold text-red-800", children: t(k.categoryError) }), _jsx("div", { className: "grid grid-cols-2 gap-3", children: categories.map((c) => {
                            const selected = c.id === categoryId;
                            return (_jsxs("button", { type: "button", "aria-pressed": selected, onClick: () => {
                                    setCategoryId(c.id);
                                    setErrors((er) => ({ ...er, category: false }));
                                }, className: `flex min-h-16 min-w-0 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-lg ${selected ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-white'}`, children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: c.icon }), _jsx("span", { className: "min-w-0 hyphens-auto [overflow-wrap:anywhere]", children: c.name }), selected && _jsx("span", { className: "sr-only", children: " (elegida)" })] }, c.id));
                        }) })] }), accounts.length > 1 && (_jsxs("label", { className: "flex flex-col gap-2 text-xl font-semibold", children: [t(k.account), _jsx("select", { value: accountId ?? '', onChange: (e) => setAccountId(e.target.value), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal", children: accounts.map((a) => (_jsx("option", { value: a.id, children: a.name }, a.id))) })] })), kind === 'expense' && isCredit && (_jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: "\u00BFFue a meses sin intereses?" }), _jsxs("div", { className: "grid grid-cols-3 gap-3", children: [_jsx(Choice, { selected: msiMonths === null, onClick: () => setMsiMonths(null), children: "No" }), MSI_OPTIONS.map((m) => (_jsxs(Choice, { selected: msiMonths === m, onClick: () => setMsiMonths(m), children: [m, " meses"] }, m)))] })] })), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: t(k.save) }), _jsx(UndoToast, { message: message, onUndo: lastSaved ? undo : undefined })] }));
}
