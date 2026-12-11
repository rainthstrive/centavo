import { useEffect, useState } from 'react';
import { deliverFile } from '../../backup/file';
import { toCsv } from '../../csv/csv';
import { formatMoney } from '../../money/money';
import { getTaxYear, listDeductions } from '../../repos/taxes';
import { taxYear } from '../../tax/tables';
import { annualWorksheet, worksheetRows, type Worksheet } from '../../tax/worksheet';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { useTaxYear } from '../taxText';
import { UndoToast } from '../UndoToast';

/** Un renglón de concepto e importe. */
function Line({ label, amount, strong, muted }: { label: string; amount: number; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${muted ? 'text-stone-600 line-through' : ''}`}>
      <dt className={strong ? 'font-bold' : ''}>{label}</dt>
      <dd className="whitespace-nowrap font-bold">{formatMoney(amount)}</dd>
    </div>
  );
}

/**
 * Hoja para la declaración anual (`#/impuestos/hoja?anio=`): sueldos, cada deducción con sus comprobantes y topes,
 * el cálculo y lo que hay que tener a la mano. Se puede llevar a una hoja de cálculo con el menú Compartir.
 */
export function TaxWorksheetScreen() {
  const db = useDb();
  const year = useTaxYear();
  const tables = taxYear(year);
  const [w, setW] = useState<Worksheet | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!tables) return;
    Promise.all([getTaxYear(db, year), listDeductions(db, year)]).then(([r, d]) => setW(annualWorksheet(year, r, d, tables)));
  }, [db, year]);

  /** Exporta la hoja como CSV y abre el menú Compartir. */
  async function exportSheet() {
    if (!w) return;
    const ok = await deliverFile(`declaracion-${year}.csv`, toCsv(worksheetRows(w)), `Hoja de la declaración ${year}`, 'text/csv');
    setMessage(ok ? 'Listo: la hoja quedó en el archivo.' : 'No se guardó el archivo.');
  }

  if (!tables) return <p className="text-xl">Todavía no tenemos las tablas del SAT para {year}.</p>;
  if (!w) return null;
  const box = 'flex flex-col gap-2 rounded-2xl bg-white p-4 text-lg ring-1 ring-stone-200';

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Hoja para tu declaración {year}</h1>
      <p className="text-lg text-stone-700">
        Tenla a la mano al presentar en el portal del SAT. Los números son una estimación; el resultado oficial es el del SAT.
      </p>

      {w.warnings.map((x) => (
        <p key={x} className="rounded-xl bg-amber-50 px-3 py-2 text-lg font-semibold text-amber-950 ring-2 ring-amber-700">⚠️ {x}</p>
      ))}

      <section aria-labelledby="ws-income" className="flex flex-col gap-2">
        <h2 id="ws-income" className="text-2xl font-bold">1. Sueldos y salarios</h2>
        <dl className={box}>
          <Line label="Ingresos gravados" amount={w.income.taxable} />
          <Line label="Ingresos exentos" amount={w.income.exempt} />
          <Line label="Total de ingresos" amount={w.income.total} strong />
          <Line label="ISR que te retuvieron" amount={w.income.withheld} />
        </dl>
        <p className="text-base text-stone-700">Vienen en tu constancia de sueldos; el portal ya los trae, compáralos.</p>
      </section>

      <section aria-labelledby="ws-ded" className="flex flex-col gap-2">
        <h2 id="ws-ded" className="text-2xl font-bold">2. Deducciones personales</h2>
        {w.groups.length === 0 && <p className="text-lg">No has anotado deducciones de {year}.</p>}
        {w.groups.map((g) => (
          <div key={g.kind} className={box}>
            <h3 className="font-bold">{g.label}</h3>
            <dl className="flex flex-col gap-1">
              {g.items.map((i, n) => (
                <Line key={n} label={`${fullDate(i.date)}${i.description ? ` · ${i.description}` : ''}`} amount={i.amount} muted={!i.counts} />
              ))}
              <div className="mt-1 border-t border-stone-200 pt-1">
                <Line label="Total que cuenta" amount={g.claimed} strong />
              </div>
            </dl>
          </div>
        ))}
        {w.limits.length > 0 && (
          <div className={box}>
            <h3 className="font-bold">Topes</h3>
            <dl className="flex flex-col gap-2">
            {w.limits.map((l) => (
              <div key={l.label} className="flex flex-col">
                <dt>{l.label}</dt>
                <dd className={l.claimed > l.cap ? 'font-semibold text-red-900' : 'text-stone-800'}>
                  Capturaste {formatMoney(l.claimed)} de {formatMoney(l.cap)} posibles
                </dd>
              </div>
            ))}
            </dl>
          </div>
        )}
      </section>

      <section aria-labelledby="ws-calc" className="flex flex-col gap-2">
        <h2 id="ws-calc" className="text-2xl font-bold">3. Cálculo</h2>
        <dl className={box}>
          <Line label="Ingresos gravados" amount={w.calc.taxable} />
          <Line label="Menos deducciones que cuentan" amount={w.calc.deductions} />
          <Line label="Base del impuesto" amount={w.calc.base} strong />
          <Line label="ISR del año" amount={w.calc.tax} />
          <Line label="Menos lo que te retuvieron" amount={w.calc.withheld} />
          <div className="mt-1 border-t-2 border-stone-300 pt-2">
            <Line label={w.calc.balance >= 0 ? 'Saldo a favor (te regresan)' : 'Saldo a cargo (pagas)'} amount={Math.abs(w.calc.balance)} strong />
          </div>
        </dl>
        <p className="text-lg">{w.mustFile ? '📌 Estás obligado a presentarla.' : 'No estás obligado a presentarla, pero si te sale a favor te conviene.'}</p>
      </section>

      <section aria-labelledby="ws-check" className="flex flex-col gap-2">
        <h2 id="ws-check" className="text-2xl font-bold">4. Antes de presentar</h2>
        <ul className={`${box} list-none`}>
          {w.checklist.map((c) => <li key={c}>☐ {c}</li>)}
        </ul>
      </section>

      <button type="button" onClick={exportSheet} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white">
        📤 Llevar la hoja a Excel
      </button>
      <UndoToast message={message} />
      <BigLink to={`/impuestos?anio=${year}`} icon="🧮" label={`Mis impuestos ${year}`} />
    </div>
  );
}
