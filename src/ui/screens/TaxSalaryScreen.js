import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { parseAmount } from '../../money/money';
import { getTaxYear, saveSalary } from '../../repos/taxes';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { useTaxYear } from '../taxText';
const toText = (c) => (c ? String(c / 100) : '');
const read = (s) => (s.trim() === '' ? 0 : parseAmount(s));
/** Lo que dice la constancia de sueldos (o la suma de los recibos de nómina del año). */
export function TaxSalaryScreen() {
    const db = useDb();
    const navigate = useNavigate();
    const year = useTaxYear();
    const [loaded, setLoaded] = useState(false);
    const [taxable, setTaxable] = useState('');
    const [exempt, setExempt] = useState('');
    const [withheld, setWithheld] = useState('');
    const [multiple, setMultiple] = useState(false);
    const [left, setLeft] = useState(false);
    const [errors, setErrors] = useState({});
    useEffect(() => {
        getTaxYear(db, year).then((r) => {
            setTaxable(toText(r.taxable));
            setExempt(toText(r.exempt));
            setWithheld(toText(r.withheld));
            setMultiple(!!r.multipleEmployers);
            setLeft(!!r.leftJob);
            setLoaded(true);
        });
    }, [db, year]);
    async function save(e) {
        e.preventDefault();
        const v = { taxable: read(taxable), exempt: read(exempt), withheld: read(withheld) };
        const bad = { taxable: !v.taxable, exempt: v.exempt === null, withheld: v.withheld === null };
        setErrors(bad);
        if (bad.taxable || bad.exempt || bad.withheld)
            return;
        await saveSalary(db, year, { taxable: v.taxable, exempt: v.exempt, withheld: v.withheld, multipleEmployers: multiple, leftJob: left });
        navigate(`/impuestos?anio=${year}`);
    }
    if (!loaded)
        return null;
    const clear = (k) => setErrors((er) => ({ ...er, [k]: false }));
    return (_jsxs("form", { onSubmit: save, noValidate: true, className: "flex flex-col gap-6", children: [_jsxs("h1", { className: "text-3xl font-bold", children: ["Mi sueldo de ", year] }), _jsxs("p", { className: "text-xl", children: ["Estos datos vienen en la ", _jsx("strong", { children: "constancia de sueldos" }), " que te da tu patr\u00F3n en enero o febrero. Si todav\u00EDa no la tienes, puedes sumar lo de tus recibos de n\u00F3mina del a\u00F1o."] }), _jsx(MoneyInput, { label: "Ingresos gravados por sueldos", value: taxable, onChange: (v) => { setTaxable(v); clear('taxable'); }, hint: 'En la constancia dice "total de ingresos gravados" o "ingresos acumulables".', error: errors.taxable && 'Escribe cuánto ganaste en el año, por ejemplo 300000', size: "normal" }), _jsx(MoneyInput, { label: "Ingresos exentos (si los tienes)", value: exempt, onChange: (v) => { setExempt(v); clear('exempt'); }, hint: "Parte del aguinaldo, prima vacacional o vales que no pagan impuesto. Si no sabes, d\u00E9jalo vac\u00EDo.", error: errors.exempt && 'Escribe una cantidad o déjalo vacío', size: "normal" }), _jsx(MoneyInput, { label: "Impuesto (ISR) que te retuvieron", value: withheld, onChange: (v) => { setWithheld(v); clear('withheld'); }, hint: 'En la constancia dice "impuesto retenido" o "ISR retenido".', error: errors.withheld && 'Escribe una cantidad o déjalo vacío', size: "normal" }), _jsxs("fieldset", { className: "flex flex-col gap-3", children: [_jsxs("legend", { className: "mb-2 text-xl font-semibold", children: ["\u00BFTe pas\u00F3 algo de esto en ", year, "?"] }), _jsxs(Choice, { selected: multiple, onClick: () => setMultiple((m) => !m), children: [multiple ? '☑️' : '⬜', " Trabaj\u00E9 con dos o m\u00E1s patrones al mismo tiempo"] }), _jsxs(Choice, { selected: left, onClick: () => setLeft((l) => !l), children: [left ? '☑️' : '⬜', " Dej\u00E9 de trabajar antes del 31 de diciembre"] })] }), _jsx("button", { type: "submit", className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white", children: "Guardar" })] }));
}
