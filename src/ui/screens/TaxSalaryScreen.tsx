import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { parseAmount } from '../../money/money';
import { getTaxYear, saveSalary } from '../../repos/taxes';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { useTaxYear } from '../taxText';

/** Centavos a texto para un campo editable; cero se deja vacío. */
const toText = (c: number) => (c ? String(c / 100) : '');
/** Vacío cuenta como cero; texto que no es cantidad → null (error). */
const read = (s: string) => (s.trim() === '' ? 0 : parseAmount(s));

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
  const [errors, setErrors] = useState<{ taxable?: boolean; exempt?: boolean; withheld?: boolean }>({});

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

  /** Valida y guarda lo de la constancia; regresa a Mis impuestos del mismo año. */
  async function save(e: FormEvent) {
    e.preventDefault();
    const v = { taxable: read(taxable), exempt: read(exempt), withheld: read(withheld) };
    const bad = { taxable: !v.taxable, exempt: v.exempt === null, withheld: v.withheld === null };
    setErrors(bad);
    if (bad.taxable || bad.exempt || bad.withheld) return;
    await saveSalary(db, year, { taxable: v.taxable!, exempt: v.exempt!, withheld: v.withheld!, multipleEmployers: multiple, leftJob: left });
    navigate(`/impuestos?anio=${year}`);
  }

  if (!loaded) return null;
  const clear = (k: keyof typeof errors) => setErrors((er) => ({ ...er, [k]: false }));

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Mi sueldo de {year}</h1>
      <p className="text-xl">
        Estos datos vienen en la <strong>constancia de sueldos</strong> que te da tu patrón en enero o febrero. Si todavía no la tienes,
        puedes sumar lo de tus recibos de nómina del año.
      </p>
      <MoneyInput
        label="Ingresos gravados por sueldos"
        value={taxable}
        onChange={(v) => { setTaxable(v); clear('taxable'); }}
        hint='En la constancia dice "total de ingresos gravados" o "ingresos acumulables".'
        error={errors.taxable && 'Escribe cuánto ganaste en el año, por ejemplo 300000'}
        size="normal"
      />
      <MoneyInput
        label="Ingresos exentos (si los tienes)"
        value={exempt}
        onChange={(v) => { setExempt(v); clear('exempt'); }}
        hint="Parte del aguinaldo, prima vacacional o vales que no pagan impuesto. Si no sabes, déjalo vacío."
        error={errors.exempt && 'Escribe una cantidad o déjalo vacío'}
        size="normal"
      />
      <MoneyInput
        label="Impuesto (ISR) que te retuvieron"
        value={withheld}
        onChange={(v) => { setWithheld(v); clear('withheld'); }}
        hint='En la constancia dice "impuesto retenido" o "ISR retenido".'
        error={errors.withheld && 'Escribe una cantidad o déjalo vacío'}
        size="normal"
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">¿Te pasó algo de esto en {year}?</legend>
        <Choice selected={multiple} onClick={() => setMultiple((m) => !m)}>
          {multiple ? '☑️' : '⬜'} Trabajé con dos o más patrones al mismo tiempo
        </Choice>
        <Choice selected={left} onClick={() => setLeft((l) => !l)}>
          {left ? '☑️' : '⬜'} Dejé de trabajar antes del 31 de diciembre
        </Choice>
      </fieldset>
      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">Guardar</button>
    </form>
  );
}
