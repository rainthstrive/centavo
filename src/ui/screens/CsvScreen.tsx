import { useEffect, useId, useRef, useState } from 'react';
import { deliverFile } from '../../backup/file';
import { MAX_CSV_BYTES } from '../../csv/csv';
import { applyImport, CsvImportError, exportMovementsCsv, movementsFileName, planImport, undoImport, type ImportPlan } from '../../csv/movements';
import { formatMoney } from '../../money/money';
import { listAccounts, type Account } from '../../repos/accounts';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { UndoToast } from '../UndoToast';

/** "1 movimiento", "3 movimientos". */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Llevar los movimientos a una hoja de cálculo, y traer los del banco. Todo con archivos, nunca por Internet. */
export function CsvScreen() {
  const db = useDb();
  const ids = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [exportMsg, setExportMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [error, setError] = useState('');
  const [imported, setImported] = useState<string[]>([]);
  const [importMsg, setImportMsg] = useState('');

  useEffect(() => {
    listAccounts(db).then((list) => {
      const own = list.filter((a) => a.type !== 'loan');
      setAccounts(own);
      setAccountId((cur) => cur ?? own.find((a) => a.type === 'debit')?.id ?? own[0]?.id ?? null);
    });
  }, [db]);

  /** Exporta todos los movimientos y abre el menú Compartir para guardar el archivo. */
  async function doExport() {
    setBusy(true);
    try {
      const { text, count } = await exportMovementsCsv(db);
      if (count === 0) {
        setExportMsg('Todavía no hay movimientos para exportar.');
        return;
      }
      const ok = await deliverFile(movementsFileName(), text, 'Movimientos de Centavo', 'text/csv');
      setExportMsg(ok ? `Listo: ${plural(count, 'movimiento', 'movimientos')} en el archivo.` : 'No se guardó el archivo.');
    } finally {
      setBusy(false);
    }
  }

  /** Lee el CSV elegido y arma el plan (qué se agregaría). Todavía no guarda nada. */
  async function onFile(file: File | undefined) {
    setPlan(null);
    setError('');
    setImportMsg('');
    setImported([]);
    if (!file || !accountId) return;
    try {
      if (file.size > MAX_CSV_BYTES) throw new CsvImportError('El archivo es muy grande. Divídelo en partes de unos meses.');
      setPlan(await planImport(db, await file.text(), accountId));
    } catch (err) {
      setError(err instanceof CsvImportError ? err.message : 'No pudimos leer el archivo. ¿Es un CSV?');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  /** Guarda lo del plan. Los ids quedan para poder deshacer. */
  async function confirm() {
    if (!plan) return;
    setBusy(true);
    try {
      const added = await applyImport(db, plan.rows);
      setImported(added);
      setImportMsg(`Listo: agregamos ${plural(added.length, 'movimiento', 'movimientos')}.`);
      setPlan(null);
    } finally {
      setBusy(false);
    }
  }

  /** Quita todo lo que se acaba de importar. */
  async function undo() {
    await undoImport(db, imported);
    setImported([]);
    setImportMsg('Listo, los quitamos todos.');
  }

  const expenses = plan?.rows.filter((r) => r.amount < 0) ?? [];
  const incomes = plan?.rows.filter((r) => r.amount > 0) ?? [];
  const sum = (rows: { amount: number }[]) => formatMoney(Math.abs(rows.reduce((s, r) => s + r.amount, 0)));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Hoja de cálculo (CSV)</h1>

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold">Llevar tus movimientos a Excel</h2>
        <p className="text-xl">Un archivo con todos tus gastos e ingresos que se abre en Excel o en Hojas de cálculo. No incluye contraseña: guárdalo en un lugar seguro.</p>
        <button type="button" onClick={doExport} disabled={busy} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white disabled:opacity-60">
          📤 Exportar mis movimientos
        </button>
        <UndoToast message={exportMsg} />
      </section>

      <section className="flex flex-col gap-4 border-t-2 border-stone-200 pt-6">
        <h2 className="text-2xl font-bold">Traer movimientos de tu banco</h2>
        <p className="text-xl">
          Descarga tu estado de cuenta en formato CSV desde la página de tu banco. Necesita una columna de <strong>fecha</strong> y otra de{' '}
          <strong>importe</strong> (o de cargo y abono). Antes de agregar nada te mostramos qué encontramos.
        </p>
        {accounts.length > 1 && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xl font-semibold">¿De qué cuenta es el archivo?</legend>
            <div className="grid grid-cols-2 gap-3">
              {accounts.map((a) => (
                <Choice key={a.id} selected={a.id === accountId} onClick={() => setAccountId(a.id)}>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{a.name}</span>
                </Choice>
              ))}
            </div>
          </fieldset>
        )}
        <input ref={fileInput} id={`${ids}-file`} type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        <label
          htmlFor={`${ids}-file`}
          className="flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold"
        >
          📂 Elegir archivo CSV
        </label>

        <div aria-live="polite" className="flex flex-col gap-4">
          {error && <p className="font-semibold text-red-900">{error}</p>}
          <UndoToast message={importMsg} onUndo={imported.length ? undo : undefined} />

          {plan && (
            <div role="group" aria-label="Lo que encontramos" className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-2 ring-emerald-800">
              {plan.rows.length > 0 ? (
                <p className="text-xl">
                  Encontramos <strong>{plural(plan.rows.length, 'movimiento nuevo', 'movimientos nuevos')}</strong>:{' '}
                  {plural(expenses.length, 'gasto', 'gastos')} por {sum(expenses)} y {plural(incomes.length, 'ingreso', 'ingresos')} por {sum(incomes)}.
                </p>
              ) : (
                <p className="text-xl font-semibold">No hay movimientos nuevos en este archivo.</p>
              )}
              {plan.duplicates > 0 && <p className="text-lg">{plural(plan.duplicates, 'ya estaba', 'ya estaban')} en Centavo y no se repite{plan.duplicates === 1 ? '' : 'n'}.</p>}
              {plan.transfers > 0 && <p className="text-lg">Las transferencias ({plan.transfers}) no se importan. Para pasar todo a otro teléfono usa el respaldo.</p>}
              {plan.problems.length > 0 && (
                <p className="text-lg text-red-900">
                  {plural(plan.problems.length, 'renglón no se entendió', 'renglones no se entendieron')}:{' '}
                  {plan.problems.slice(0, 5).map((p) => `renglón ${p.line} (${p.reason})`).join(', ')}
                  {plan.problems.length > 5 ? '…' : ''}.
                </p>
              )}
              {plan.rows.length > 0 && (
                <>
                  <ul className="flex flex-col gap-2">
                    {plan.rows.slice(0, 5).map((r) => (
                      <li key={r.line} className="flex items-baseline justify-between gap-3 border-b border-stone-200 pb-2 text-lg">
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {fullDate(r.date)}
                          {r.description ? ` · ${r.description}` : ''}
                          <span className="block text-base text-stone-600">{r.categoryName}</span>
                        </span>
                        <span className={`shrink-0 font-bold ${r.amount < 0 ? 'text-red-900' : 'text-emerald-900'}`}>
                          {r.amount < 0 ? '−' : '+'}{formatMoney(Math.abs(r.amount))}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {plan.rows.length > 5 && <p className="text-lg text-stone-700">y {plan.rows.length - 5} más.</p>}
                  <p className="text-lg text-stone-700">Los que no traen categoría quedan en "Otros gastos" u "Otros ingresos".</p>
                  <button type="button" onClick={confirm} disabled={busy} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white disabled:opacity-60">
                    Sí, agregar {plural(plan.rows.length, 'movimiento', 'movimientos')}
                  </button>
                </>
              )}
              <button type="button" onClick={() => setPlan(null)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold">
                {plan.rows.length > 0 ? 'No, cancelar' : 'Cerrar'}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
