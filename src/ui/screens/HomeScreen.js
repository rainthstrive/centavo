import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { listBills } from '../../repos/bills';
import { backupDue } from '../../backup/backup';
import { taxHomeDetail } from '../taxText';
import { budgetOverview } from '../../repos/budgets';
import { listGoals } from '../../repos/goals';
import { deleteTransaction, spendByCategory } from '../../repos/transactions';
import { syncBillReminders } from '../../bills/sync';
import { autoRunMessage, runRecurringNow } from '../recurringRun';
import { UndoToast } from '../UndoToast';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { currentMonth, today } from '../useMonth';
export function HomeScreen() {
    const db = useDb();
    const [spent, setSpent] = useState(null);
    const [billsDetail, setBillsDetail] = useState();
    const [budgetDetail, setBudgetDetail] = useState();
    const [goalDetail, setGoalDetail] = useState();
    const [taxDetail, setTaxDetail] = useState();
    const [backupDetail, setBackupDetail] = useState();
    const [autoRuns, setAutoRuns] = useState([]);
    const [autoMessage, setAutoMessage] = useState('');
    async function loadSpent() {
        const rows = await spendByCategory(db, currentMonth());
        setSpent(rows.reduce((sum, r) => sum + r.spent, 0));
    }
    async function undoAutoRuns() {
        for (const r of autoRuns)
            await deleteTransaction(db, r.transactionId);
        setAutoRuns([]);
        setAutoMessage('Listo, los quitamos. En esas fechas ya no se vuelven a anotar.');
        await loadSpent();
        refresh();
    }
    useEffect(() => {
        // Primero anota los pagos e ingresos fijos que ya tocaron, y luego calcula lo demás.
        runRecurringNow(db, today())
            .then((runs) => {
            if (runs.length) {
                setAutoRuns(runs);
                setAutoMessage(autoRunMessage(runs));
                void syncBillReminders(db, today());
            }
        })
            .catch((err) => console.error(err))
            .finally(() => {
            void loadSpent();
            refresh();
        });
    }, [db]);
    function refresh() {
        listBills(db, today()).then((bills) => {
            const overdue = bills.filter((b) => b.status === 'overdue').length;
            const soon = bills.filter((b) => b.status === 'today' || b.status === 'soon').length;
            const parts = [];
            if (overdue)
                parts.push(`${overdue} ${overdue === 1 ? 'vencido' : 'vencidos'}`);
            if (soon)
                parts.push(`${soon} por vencer`);
            setBillsDetail(parts.length ? parts.join(', ') : undefined);
        });
        budgetOverview(db, currentMonth()).then((lines) => {
            const over = lines.filter((l) => l.level === 'over').length;
            const near = lines.filter((l) => l.level === 'warning').length;
            const parts = [];
            if (over)
                parts.push(`${over} ${over === 1 ? 'límite rebasado' : 'límites rebasados'}`);
            if (near)
                parts.push(`${near} cerca del límite`);
            setBudgetDetail(parts.length ? parts.join(', ') : undefined);
        });
        taxHomeDetail(db, today()).then(setTaxDetail);
        backupDue(db).then(({ due, days }) => {
            if (due)
                setBackupDetail(days === null ? 'Todavía no haces un respaldo' : `Tu último respaldo fue hace ${days} días`);
        });
        listGoals(db, today()).then((goals) => {
            const first = goals[0];
            setGoalDetail(first ? `${first.name}: ${Math.round(first.plan.ratio * 100)} %` : undefined);
        });
    }
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('home.title') }), _jsxs("section", { "aria-live": "polite", className: "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200", children: [_jsx("p", { className: "text-lg text-stone-700", children: t('home.spentThisMonth') }), _jsx("p", { className: "text-4xl font-bold", children: spent === null ? '…' : formatMoney(spent) })] }), _jsx(UndoToast, { message: autoMessage, onUndo: autoRuns.length ? undoAutoRuns : undefined }), _jsxs("div", { className: "flex flex-col gap-4", children: [_jsx(BigLink, { to: "/gasto", icon: "\u2795", label: t('home.addExpense'), primary: true }), _jsx(BigLink, { to: "/ingreso", icon: "\uD83D\uDCB0", label: t('home.addIncome') }), _jsx(BigLink, { to: "/recibos", icon: "\uD83E\uDDFE", label: t('home.bills'), detail: billsDetail }), _jsx(BigLink, { to: "/metas", icon: "\uD83C\uDFAF", label: t('home.goals'), detail: goalDetail, detailTone: "info" }), _jsx(BigLink, { to: "/resumen", icon: "\uD83D\uDCCA", label: t('home.summary'), detail: budgetDetail }), _jsx(BigLink, { to: "/impuestos", icon: "\uD83E\uDDEE", label: "Mis impuestos", detail: taxDetail, detailTone: "info" }), _jsx(BigLink, { to: "/cuentas", icon: "\uD83C\uDFE6", label: t('home.accounts') }), _jsx(BigLink, { to: "/fijos", icon: "\uD83D\uDD04", label: "Pagos e ingresos fijos" }), _jsx(BigLink, { to: "/respaldo", icon: "\uD83D\uDEDF", label: t('home.backup'), detail: backupDetail })] })] }));
}
