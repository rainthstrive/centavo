import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { syncBillReminders } from '../../bills/sync';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { billIcon, listBills, restoreBill } from '../../repos/bills';
import { BigLink } from '../BigButton';
import { describeDue } from '../billStatus';
import { useDb } from '../DbContext';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
export function BillsScreen() {
    const db = useDb();
    const location = useLocation();
    const navigate = useNavigate();
    const archivedId = location.state?.archived;
    const [bills, setBills] = useState(null);
    const [message, setMessage] = useState(archivedId ? t('bills.archived') : '');
    async function load() {
        setBills(await listBills(db, today()));
    }
    useEffect(() => {
        load();
    }, [db]);
    async function undoArchive() {
        if (!archivedId)
            return;
        await restoreBill(db, archivedId);
        navigate('.', { replace: true, state: null });
        setMessage('');
        await load();
        await syncBillReminders(db, today());
    }
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('bills.title') }), bills?.length === 0 && _jsx("p", { className: "text-xl", children: t('bills.empty') }), _jsx("ul", { className: "flex flex-col gap-4", children: bills?.map((b) => {
                    const due = describeDue(b.status, b.days, b.nextDue);
                    return (_jsx("li", { children: _jsxs(Link, { to: `/recibos/${b.id}`, className: "flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-white p-4", children: [_jsxs("span", { className: "flex items-center gap-3 text-2xl font-bold", children: [_jsx("span", { "aria-hidden": "true", children: billIcon(b.kind) }), b.name] }), _jsxs("span", { className: `flex items-center gap-2 rounded-xl px-3 py-2 text-lg font-semibold ring-2 ${due.className}`, children: [_jsx("span", { "aria-hidden": "true", children: due.icon }), due.text] }), b.lastAmount !== null && (_jsxs("span", { className: "text-lg text-stone-700", children: ["La vez pasada pagaste ", formatMoney(b.lastAmount)] })), _jsx("span", { className: "text-lg font-bold text-emerald-900 underline", children: t('bills.open') })] }) }, b.id));
                }) }), _jsx(BigLink, { to: "/recibos/nuevo", icon: "\u2795", label: t('bills.add'), primary: bills?.length === 0 }), _jsx(UndoToast, { message: message, onUndo: archivedId ? undoArchive : undefined })] }));
}
