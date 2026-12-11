import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useState } from 'react';
import { Choice } from '../Choice';
import { useNavigate } from 'react-router';
import { syncBillReminders } from '../../bills/sync';
import { t } from '../../i18n';
import { addBill, billPresets } from '../../repos/bills';
import { listAccounts } from '../../repos/accounts';
import { useDb } from '../DbContext';
import { today } from '../useMonth';
export function AddBillScreen() {
    const db = useDb();
    const navigate = useNavigate();
    const ids = useId();
    const [kind, setKind] = useState(null);
    const [name, setName] = useState('');
    const [dueDayText, setDueDayText] = useState('');
    const [frequency, setFrequency] = useState(1);
    const [contract, setContract] = useState('');
    const [reminderDays, setReminderDays] = useState(3);
    const [accountId, setAccountId] = useState();
    const [errors, setErrors] = useState({});
    useEffect(() => {
        listAccounts(db).then((a) => setAccountId(a[0]?.id));
    }, [db]);
    function pick(k) {
        setErrors((er) => ({ ...er, kind: false }));
        const preset = billPresets.find((p) => p.kind === k);
        setKind(k);
        setName(preset.name);
        setFrequency(preset.frequencyMonths);
    }
    async function save(e) {
        e.preventDefault();
        const dueDay = Number(dueDayText);
        const bad = { kind: !kind, dueDay: !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 };
        setErrors(bad);
        if (bad.kind || bad.dueDay || !kind)
            return;
        await addBill(db, { kind, name: name || billPresets.find((p) => p.kind === kind).name, dueDay, frequencyMonths: frequency, contractNumber: contract, reminderDays, accountId }, today());
        await syncBillReminders(db, today(), true);
        navigate('/recibos');
    }
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('bills.add') }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t('bill.kind') }), errors.kind && _jsx("p", { className: "font-semibold text-red-800", children: "Elige qu\u00E9 recibo es" }), _jsx("div", { className: "grid grid-cols-2 gap-3", children: billPresets.map((p) => (_jsxs(Choice, { selected: kind === p.kind, onClick: () => pick(p.kind), children: [_jsx("span", { "aria-hidden": "true", className: "text-2xl", children: p.icon }), _jsx("span", { className: "min-w-0 [overflow-wrap:anywhere]", children: p.name })] }, p.kind))) })] }), kind && (_jsxs(_Fragment, { children: [_jsxs("label", { className: "flex flex-col gap-2 text-xl font-semibold", children: [t('bill.name'), _jsx("input", { value: name, onChange: (e) => setName(e.target.value), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal" })] }), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-day`, className: "text-xl font-semibold", children: t('bill.dueDay') }), _jsx("input", { id: `${ids}-day`, inputMode: "numeric", value: dueDayText, onChange: (e) => {
                                    setDueDayText(e.target.value.replace(/\D/g, '').slice(0, 2));
                                    setErrors((er) => ({ ...er, dueDay: false }));
                                }, "aria-describedby": `${ids}-day-hint`, "aria-invalid": errors.dueDay || undefined, className: "min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-3xl font-bold" }), _jsx("p", { id: `${ids}-day-hint`, className: errors.dueDay ? 'font-semibold text-red-800' : 'text-stone-600', children: errors.dueDay ? t('bill.dueDayError') : t('bill.dueDayHint') })] }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t('bill.frequency') }), _jsxs("div", { className: "grid grid-cols-2 gap-3", children: [_jsx(Choice, { selected: frequency === 1, onClick: () => setFrequency(1), children: t('bill.monthly') }), _jsx(Choice, { selected: frequency === 2, onClick: () => setFrequency(2), children: t('bill.bimonthly') })] })] }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsx("legend", { className: "mb-2 text-xl font-semibold", children: t('bill.reminder') }), _jsx("div", { className: "grid grid-cols-3 gap-3", children: [1, 3, 5].map((d) => (_jsxs(Choice, { selected: reminderDays === d, onClick: () => setReminderDays(d), children: [d, " ", d === 1 ? 'día' : 'días'] }, d))) })] }), _jsxs("label", { className: "flex flex-col gap-2 text-xl font-semibold", children: [t('bill.contract'), _jsx("input", { value: contract, onChange: (e) => setContract(e.target.value), autoComplete: "off", className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal" })] })] })), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: t('bill.save') })] }));
}
