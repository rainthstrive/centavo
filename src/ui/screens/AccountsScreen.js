import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { listAccounts, restoreAccount } from '../../repos/accounts';
import { BigLink } from '../BigButton';
import { accountIcon, describeBalance } from '../accountText';
import { useDb } from '../DbContext';
import { UndoToast } from '../UndoToast';
/** Cuánto hay en cada lugar (efectivo, banco, tarjeta) y el total. */
export function AccountsScreen() {
    const db = useDb();
    const location = useLocation();
    const navigate = useNavigate();
    const state = location.state;
    const [accounts, setAccounts] = useState(null);
    const [message, setMessage] = useState(state?.archived ? t('accounts.archived') : state?.saved ?? '');
    async function load() {
        setAccounts(await listAccounts(db));
    }
    useEffect(() => {
        load();
    }, [db]);
    async function undoArchive() {
        if (!state?.archived)
            return;
        await restoreAccount(db, state.archived);
        navigate('.', { replace: true, state: null });
        setMessage('');
        await load();
    }
    const isDebt = (a) => a.type === 'credit' || a.type === 'loan';
    const have = (accounts ?? []).filter((a) => !isDebt(a)).reduce((sum, a) => sum + a.balance, 0);
    const owe = (accounts ?? []).filter(isDebt).reduce((sum, a) => sum - a.balance, 0);
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('accounts.title') }), _jsx("p", { className: "text-xl", children: t('accounts.intro') }), _jsxs("section", { className: "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200", children: [_jsx("p", { className: "text-lg text-stone-700", children: t('accounts.total') }), _jsx("p", { className: `text-4xl font-bold ${have < 0 ? 'text-red-900' : ''}`, children: accounts === null ? '…' : formatMoney(have) }), owe > 0 && (_jsxs("p", { className: "mt-2 text-xl font-semibold text-red-900", children: [t('accounts.owe'), " ", formatMoney(owe)] }))] }), _jsx(UndoToast, { message: message, onUndo: state?.archived && message ? undoArchive : undefined }), _jsx("ul", { className: "flex flex-col gap-3", children: accounts?.map((a) => {
                    const b = describeBalance(a);
                    return (_jsx("li", { children: _jsxs(Link, { to: a.type === 'credit' ? `/tarjeta/${a.id}` : `/cuentas/${a.id}`, className: "flex min-h-16 items-center gap-3 rounded-2xl border-2 border-stone-300 bg-white px-4 py-3", children: [_jsx("span", { "aria-hidden": "true", className: "text-3xl", children: accountIcon[a.type] }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsx("span", { className: "text-xl font-semibold [overflow-wrap:anywhere]", children: a.name }), _jsx("span", { className: `text-lg ${b.className}`, children: b.text })] }), _jsx("span", { className: "text-lg font-bold text-emerald-900 underline", children: a.type === 'credit' ? 'Ver' : t('accounts.edit') })] }) }, a.id));
                }) }), accounts && accounts.length > 1 && _jsx(BigLink, { to: "/mover", icon: "\uD83D\uDD01", label: "Pasar dinero de una cuenta a otra", primary: true }), _jsx(BigLink, { to: "/cuentas/nueva", icon: "\u2795", label: t('accounts.add') })] }));
}
