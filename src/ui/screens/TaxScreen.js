import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts } from '../../repos/accounts';
import { deleteDeduction, getTaxYear, listDeductions, markFiled, markRefundPaid, markRefundRejected, undoRefund, unmarkFiled, } from '../../repos/taxes';
import { syncBillReminders } from '../../bills/sync';
import { estimateAnnual, pprRoom } from '../../tax/calc';
import { taxYear, taxYears } from '../../tax/tables';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { MoneyInput } from '../MoneyInput';
import { kindInfo, useTaxYear } from '../taxText';
import { today } from '../useMonth';
const toText = (c) => (c ? String(c / 100) : '');
/** Declaración anual de asalariados: cuánto te saldría, deducciones, PPR y devolución. */
export function TaxScreen() {
    const db = useDb();
    const year = useTaxYear();
    const tables = taxYear(year);
    const [record, setRecord] = useState(null);
    const [deductions, setDeductions] = useState([]);
    const [confirmId, setConfirmId] = useState(null);
    async function load() {
        const [r, d] = await Promise.all([getTaxYear(db, year), listDeductions(db, year)]);
        setRecord(r);
        setDeductions(d);
    }
    useEffect(() => {
        load();
    }, [db, year]);
    const years = Object.keys(taxYears).map(Number);
    const q = `?anio=${year}`;
    if (!tables) {
        return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsxs("h1", { className: "text-3xl font-bold", children: ["Mis impuestos ", year] }), _jsxs("p", { className: "text-xl", children: ["Todav\u00EDa no tenemos las tablas del SAT para ", year, ". Actualiza Centavo cuando se publiquen."] }), _jsx(BigLink, { to: `/impuestos?anio=${years.at(-1)}`, icon: "\uD83D\uDCC5", label: `Ver ${years.at(-1)}` })] }));
    }
    if (!record)
        return null;
    const result = estimateAnnual(record, deductions, tables);
    const ppr = pprRoom(record, deductions, tables);
    const hasSalary = record.taxable > 0;
    const saved = result.taxWithoutDeductions - result.tax;
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsxs("h1", { className: "text-3xl font-bold", children: ["Mis impuestos ", year] }), _jsxs("p", { className: "text-lg text-stone-700", children: ["Declaraci\u00F3n anual de sueldos. Se presenta en abril de ", year + 1, ", a m\u00E1s tardar el 30."] }), !hasSalary ? (_jsxs("section", { className: "flex flex-col gap-3 rounded-2xl bg-amber-50 p-5 ring-2 ring-amber-600", children: [_jsx("p", { className: "text-xl font-semibold text-amber-950", children: "Para saber si te regresan dinero, primero escribe lo que dice tu constancia de sueldos." }), _jsx(BigLink, { to: `/impuestos/sueldo${q}`, icon: "\uD83D\uDCBC", label: "Escribir lo de mi sueldo", primary: true })] })) : (_jsxs("section", { "aria-live": "polite", className: "flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200", children: [result.balance > 0 ? (_jsxs(_Fragment, { children: [_jsx("p", { className: "text-lg", children: "\u2705 Te saldr\u00EDa a favor, aproximadamente" }), _jsx("p", { className: "text-4xl font-bold text-emerald-900", children: formatMoney(result.balance) }), _jsx("p", { className: "text-lg", children: "Es dinero que el SAT te puede regresar si presentas tu declaraci\u00F3n." })] })) : result.balance < 0 ? (_jsxs(_Fragment, { children: [_jsx("p", { className: "text-lg font-semibold text-red-900", children: "\u26A0\uFE0F Tendr\u00EDas que pagar, aproximadamente" }), _jsx("p", { className: "text-4xl font-bold text-red-900", children: formatMoney(-result.balance) })] })) : (_jsx("p", { className: "text-2xl font-bold", children: "Sales en ceros: ni pagas ni te regresan." })), saved > 0 && _jsxs("p", { className: "text-lg", children: ["Tus deducciones te ahorran ", formatMoney(saved), " de impuesto."] }), _jsx("p", { className: `text-lg ${result.mustFile ? 'font-semibold' : ''}`, children: result.mustFile
                            ? '📌 Estás obligado a presentar la declaración.'
                            : result.balance > 0
                                ? 'No estás obligado a presentarla, pero te conviene para recuperar ese dinero.'
                                : 'No estás obligado a presentarla.' }), _jsx("p", { className: "text-stone-700", children: "Es una estimaci\u00F3n. El resultado oficial es el que te da el SAT al presentar." })] })), _jsx(BigLink, { to: `/impuestos/sueldo${q}`, icon: "\uD83D\uDCBC", label: "Lo de mi sueldo", detail: hasSalary ? `${formatMoney(record.taxable)} de sueldo y ${formatMoney(record.withheld)} de impuesto retenido` : undefined, detailTone: "info" }), hasSalary && ppr.room > 0 && (_jsxs("section", { className: "rounded-2xl bg-sky-50 p-4 text-lg ring-2 ring-sky-700", children: ["\uD83C\uDFE6 Puedes poner hasta ", _jsx("strong", { children: formatMoney(ppr.room) }), " m\u00E1s en tu PPR ", year === Number(today().slice(0, 4)) ? 'antes del 31 de diciembre ' : '', "y deducirlo. Te ahorrar\u00EDas cerca de ", _jsx("strong", { children: formatMoney(ppr.saving) }), " de impuesto."] })), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsx("h2", { className: "text-2xl font-bold", children: "Gastos que puedes deducir" }), _jsxs("div", { className: "flex flex-col gap-1 rounded-2xl bg-white p-4 text-lg ring-1 ring-stone-200", children: [_jsxs("p", { children: ["M\u00E9dicos, seguros y otros: usas ", formatMoney(result.general), " de tu tope de ", formatMoney(result.generalCap), ".", result.generalClaimed > result.general && ' ⚠️ Ya llegaste al tope; lo demás no cuenta.'] }), _jsxs("p", { children: ["PPR: ", formatMoney(result.retirement), " de ", formatMoney(result.retirementCap), " posibles."] }), result.tuitionClaimed > 0 && (_jsxs("p", { children: ["Colegiaturas: cuentan ", formatMoney(result.tuition), " de ", formatMoney(result.tuitionClaimed), result.tuition < result.tuitionClaimed ? ' (hay un tope por alumno y nivel)' : '', "."] })), result.excludedCash > 0 && (_jsxs("p", { className: "font-semibold text-red-900", children: ["\u26A0\uFE0F ", formatMoney(result.excludedCash), " en gastos m\u00E9dicos pagados en efectivo no cuentan."] }))] }), _jsx(BigLink, { to: `/impuestos/deduccion${q}`, icon: "\u2795", label: "Agregar un gasto deducible" }), _jsx("ul", { className: "flex flex-col gap-3", children: deductions.map((d) => {
                            const info = kindInfo(d.kind);
                            return (_jsxs("li", { className: "flex flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-stone-200", children: [_jsxs("span", { className: "flex items-baseline justify-between gap-3 text-lg", children: [_jsxs("span", { className: "min-w-0 font-semibold [overflow-wrap:anywhere]", children: [_jsxs("span", { "aria-hidden": "true", children: [info.icon, " "] }), d.description || info.label, d.student ? ` · ${d.student}` : ''] }), _jsx("span", { className: "shrink-0 font-bold", children: formatMoney(d.amount) })] }), _jsxs("span", { className: "text-stone-700", children: [fullDate(d.date), d.paidCash && _jsx("span", { className: "font-semibold text-red-900", children: " \u00B7 Pagado en efectivo: no cuenta" })] }), confirmId === d.id ? (_jsxs("span", { role: "group", "aria-label": "\u00BFBorrar este gasto?", className: "grid grid-cols-2 gap-2", children: [_jsx("button", { type: "button", onClick: async () => {
                                                    await deleteDeduction(db, d.id);
                                                    setConfirmId(null);
                                                    await load();
                                                }, className: "min-h-14 rounded-xl bg-red-800 px-3 text-lg font-bold text-white", children: "S\u00ED, borrarlo" }), _jsx("button", { type: "button", onClick: () => setConfirmId(null), className: "min-h-14 rounded-xl border-2 border-stone-400 bg-white px-3 text-lg font-semibold", children: "No" })] })) : (_jsx("button", { type: "button", onClick: () => setConfirmId(d.id), className: "min-h-12 self-start rounded-xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold", children: "\uD83D\uDDD1\uFE0F Borrar" }))] }, d.id));
                        }) })] }), _jsx(FilingSection, { record: record, estimate: hasSalary ? result.balance : 0, onChange: async () => {
                    await load();
                    void syncBillReminders(db, today());
                } }), years.length > 1 && (_jsx("nav", { "aria-label": "Otros a\u00F1os", className: "flex flex-wrap gap-3", children: years.filter((y) => y !== year).map((y) => (_jsxs(Link, { to: `/impuestos?anio=${y}`, className: "min-h-12 rounded-xl border-2 border-stone-400 bg-white px-4 py-2 text-lg font-semibold", children: ["Ver ", y] }, y))) }))] }));
}
/** Ya presenté / esperando devolución / ya me depositaron. */
function FilingSection({ record, estimate, onChange }) {
    const db = useDb();
    const [open, setOpen] = useState(null);
    const [amountText, setAmountText] = useState('');
    const [error, setError] = useState(false);
    const [accounts, setAccounts] = useState([]);
    const [accountId, setAccountId] = useState('');
    const year = record.year;
    useEffect(() => {
        listAccounts(db).then((a) => {
            setAccounts(a);
            setAccountId(a[0]?.id ?? '');
        });
    }, [db]);
    function start(what, amount) {
        setOpen(what);
        setAmountText(toText(Math.max(0, amount)));
        setError(false);
    }
    async function submit() {
        const typed = amountText.trim() === '' ? 0 : parseAmount(amountText);
        if (typed === null || (open === 'paid' && !typed))
            return setError(true);
        if (open === 'file')
            await markFiled(db, year, today(), typed);
        else
            await markRefundPaid(db, year, { amount: typed, date: today(), accountId });
        setOpen(null);
        await onChange();
    }
    const button = 'min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold';
    return (_jsxs("section", { className: "flex flex-col gap-3 border-t-2 border-stone-200 pt-6", children: [_jsxs("h2", { className: "text-2xl font-bold", children: ["Mi declaraci\u00F3n ", year] }), !record.filedDate ? (open !== 'file' ? (_jsx("button", { type: "button", onClick: () => start('file', estimate), className: button, children: "\uD83D\uDCE8 Ya present\u00E9 mi declaraci\u00F3n" })) : (_jsxs("form", { className: "flex flex-col gap-3", onSubmit: (e) => { e.preventDefault(); submit(); }, children: [_jsx(MoneyInput, { label: "\u00BFCu\u00E1nto saldo a favor pediste que te regresaran?", value: amountText, onChange: (v) => { setAmountText(v); setError(false); }, hint: "Viene en el acuse de tu declaraci\u00F3n. Si te sali\u00F3 a pagar o en ceros, d\u00E9jalo vac\u00EDo.", error: error && 'Escribe una cantidad, por ejemplo 4272 o deja vacío', size: "normal" }), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white", children: "Guardar" }), _jsx("button", { type: "button", onClick: () => setOpen(null), className: button, children: "Cancelar" })] }))) : (_jsxs(_Fragment, { children: [_jsxs("p", { className: "text-xl", children: ["\u2705 La presentaste el ", fullDate(record.filedDate), "."] }), record.refundStatus === 'waiting' && (_jsxs(_Fragment, { children: [_jsxs("p", { className: "rounded-2xl bg-amber-50 p-4 text-lg ring-2 ring-amber-600", children: ["\u23F3 Esperando tu devoluci\u00F3n de ", _jsx("strong", { children: formatMoney(record.filedBalance ?? 0) }), ". El SAT suele depositarla en unos d\u00EDas o semanas a la cuenta CLABE que pusiste en la declaraci\u00F3n."] }), open !== 'paid' ? (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", onClick: () => start('paid', record.filedBalance ?? 0), className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white", children: "\uD83D\uDCB0 Ya me depositaron" }), _jsx("button", { type: "button", onClick: async () => { await markRefundRejected(db, year); await onChange(); }, className: button, children: "Me la rechazaron" })] })) : (_jsxs("form", { className: "flex flex-col gap-3", onSubmit: (e) => { e.preventDefault(); submit(); }, children: [_jsx(MoneyInput, { label: "\u00BFCu\u00E1nto te depositaron?", value: amountText, onChange: (v) => { setAmountText(v); setError(false); }, error: error && 'Escribe una cantidad mayor a cero', size: "normal" }), accounts.length > 1 && (_jsxs("label", { className: "flex flex-col gap-2 text-xl font-semibold", children: ["\u00BFEn qu\u00E9 cuenta?", _jsx("select", { value: accountId, onChange: (e) => setAccountId(e.target.value), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal", children: accounts.map((a) => _jsx("option", { value: a.id, children: a.name }, a.id)) })] })), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white", children: "Guardar" }), _jsx("button", { type: "button", onClick: () => setOpen(null), className: button, children: "Cancelar" })] }))] })), record.refundStatus === 'paid' && (_jsxs("p", { className: "text-xl", children: ["\uD83D\uDCB0 Te depositaron ", formatMoney(record.refundAmount ?? 0), " el ", fullDate(record.refundDate), ". Lo sumamos a tus ingresos."] })), record.refundStatus === 'rejected' && (_jsx("p", { className: "text-lg", children: "\u274C Te rechazaron la devoluci\u00F3n. El motivo llega a tu buz\u00F3n tributario en el sitio del SAT. Puedes pedirla de nuevo con una solicitud de devoluci\u00F3n." })), (record.refundStatus === 'paid' || record.refundStatus === 'rejected') && (_jsx("button", { type: "button", onClick: async () => { await undoRefund(db, year); await onChange(); }, className: button, children: "Me equivoqu\u00E9: sigo esperando" })), record.refundStatus !== 'paid' && (_jsx("button", { type: "button", onClick: async () => { await unmarkFiled(db, year); await onChange(); }, className: "min-h-12 self-start text-lg font-semibold text-stone-700 underline", children: "Me equivoqu\u00E9: todav\u00EDa no la presento" }))] }))] }));
}
