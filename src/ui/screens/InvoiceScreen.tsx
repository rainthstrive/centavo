import { useEffect, useId, useRef, useState } from 'react';
import { deductionFor, invoiceWarnings, paidCash, paymentFormText } from '../../cfdi/deduction';
import { InvoiceError, MAX_XML_BYTES, parseInvoice, type Invoice } from '../../cfdi/parse';
import { formatMoney } from '../../money/money';
import { listAccounts, type Account } from '../../repos/accounts';
import { listCategories, type Category } from '../../repos/categories';
import { importInvoice, invoiceImportedOn, removeInvoice } from '../../repos/invoices';
import type { DeductionKind } from '../../tax/calc';
import type { TuitionLevel } from '../../tax/tables';
import { BigLink } from '../BigButton';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { kindInfo, tuitionLevels, useTaxYear } from '../taxText';
import { UndoToast } from '../UndoToast';

/** Por qué no se pudo leer el archivo, en palabras. */
const errorText: Record<InvoiceError['reason'], string> = {
  notCfdi: 'Este archivo no parece una factura electrónica (CFDI). Elige el archivo .xml que te mandaron con la factura, no el PDF.',
  tooBig: 'El archivo es demasiado grande para ser una factura.',
  notIncome: 'Es una nota de crédito, un recibo de nómina o un comprobante de pago. Por ahora solo se pueden traer facturas de compra.',
  notPesos: 'La factura no está en pesos. Por ahora solo se pueden traer facturas en pesos.',
  notStamped: 'La factura no tiene folio fiscal (no está timbrada), así que no es válida ante el SAT.',
  corrupt: 'Le faltan datos a la factura (fecha, total o RFC). Pide que te la manden de nuevo.',
};

/** Categoría que se propone para el gasto según la deducción. */
const categoryFor: Partial<Record<DeductionKind, string>> = {
  medical: 'Salud y farmacia',
  insurance: 'Salud y farmacia',
  tuition: 'Escuela y colegiaturas',
  schoolTransport: 'Escuela y colegiaturas',
};

/**
 * Traer una factura (`#/impuestos/factura`): se elige el XML, se muestra qué dice y se anota como gasto, como
 * deducción o las dos cosas, con Deshacer. Todo se lee en el teléfono; nada sale de él.
 */
export function InvoiceScreen() {
  const db = useDb();
  const ids = useId();
  const year = useTaxYear();
  const fileInput = useRef<HTMLInputElement>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [already, setAlready] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [asExpense, setAsExpense] = useState(true);
  const [asDeduction, setAsDeduction] = useState(true);
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [student, setStudent] = useState('');
  const [level, setLevel] = useState<TuitionLevel | null>(null);
  const [formError, setFormError] = useState('');
  const [message, setMessage] = useState('');
  const [lastUuid, setLastUuid] = useState<string | null>(null);

  useEffect(() => {
    listAccounts(db).then((a) => {
      const usable = a.filter((x) => x.type !== 'investment');
      setAccounts(usable);
      setAccountId((id) => id || usable[0]?.id || '');
    });
    listCategories(db, 'expense').then(setCategories);
  }, [db]);

  const deduction = invoice ? deductionFor(invoice.receiver.use) : null;

  /** Lee el XML elegido. Todavía no guarda nada. */
  async function onFile(file: File | undefined) {
    setInvoice(null);
    setError('');
    setFormError('');
    setMessage('');
    setLastUuid(null);
    if (!file) return;
    try {
      if (file.size > MAX_XML_BYTES) throw new InvoiceError('tooBig');
      const inv = parseInvoice(await file.text());
      const d = deductionFor(inv.receiver.use);
      setInvoice(inv);
      setAlready(await invoiceImportedOn(db, inv.uuid));
      setAsExpense(true);
      setAsDeduction(!!d && !(d.kind === 'medical' && paidCash(inv)));
      const wanted = (d && categoryFor[d.kind]) ?? 'Otros gastos';
      setCategoryId(categories.find((c) => c.name === wanted)?.id ?? categories[0]?.id ?? '');
      setLevel(null);
    } catch (err) {
      setError(err instanceof InvoiceError ? errorText[err.reason] : 'No pudimos leer el archivo. ¿Es el .xml de la factura?');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  /** Guarda lo elegido, todo o nada. */
  async function save() {
    if (!invoice) return;
    if (!asExpense && !(asDeduction && deduction)) return setFormError('Elige anotarla como gasto, como deducción o las dos.');
    if (asDeduction && deduction?.kind === 'tuition' && !level) return setFormError('Elige el nivel escolar.');
    try {
      await importInvoice(db, invoice, {
        expense: asExpense ? { accountId, categoryId } : null,
        deduction: asDeduction && deduction ? { kind: deduction.kind, student: student || undefined, level: level ?? undefined } : null,
      });
      setLastUuid(invoice.uuid);
      setMessage(`Anotamos la factura de ${invoice.issuer.name ?? invoice.issuer.rfc} por ${formatMoney(invoice.total)}`);
      setInvoice(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    }
  }

  /** Quita lo que se acaba de anotar. */
  async function undo() {
    if (!lastUuid) return;
    await removeInvoice(db, lastUuid);
    setLastUuid(null);
    setMessage('Listo, lo quitamos');
  }

  const select = 'min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl';
  const warnings = invoice ? invoiceWarnings(invoice) : [];
  const invYear = invoice ? Number(invoice.date.slice(0, 4)) : year;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Traer una factura</h1>
      <p className="text-xl">
        Elige el archivo <strong>.xml</strong> de tu factura (te llega por correo junto al PDF). Lo leemos aquí en tu teléfono, sin
        conectarnos a nada, y te decimos si la puedes deducir.
      </p>

      <input ref={fileInput} id={`${ids}-file`} type="file" accept=".xml,text/xml,application/xml" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
      <label htmlFor={`${ids}-file`} className="flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold">
        📂 Elegir el archivo XML
      </label>

      <div aria-live="polite" className="flex flex-col gap-4">
        {error && <p className="font-semibold text-red-900">{error}</p>}
        <UndoToast message={message} onUndo={lastUuid ? undo : undefined} />

        {invoice && (
          <section aria-label="Lo que dice la factura" className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-2 ring-emerald-800">
            <dl className="flex flex-col gap-2 text-lg">
              <div className="flex justify-between gap-3"><dt>De</dt><dd className="text-right font-semibold [overflow-wrap:anywhere]">{invoice.issuer.name ?? invoice.issuer.rfc}</dd></div>
              <div className="flex justify-between gap-3"><dt>Fecha</dt><dd className="font-semibold">{fullDate(invoice.date)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Total</dt><dd className="text-2xl font-bold">{formatMoney(invoice.total)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Pagada con</dt><dd className="font-semibold">{paymentFormText(invoice.paymentForm)}</dd></div>
              <div className="flex justify-between gap-3"><dt>A nombre de</dt><dd className="font-semibold">{invoice.receiver.rfc}</dd></div>
              {invoice.concepts.length > 0 && (
                <div className="flex flex-col gap-1"><dt>Por</dt><dd className="text-stone-800">{invoice.concepts.slice(0, 3).join(' · ')}</dd></div>
              )}
            </dl>
            <p className="rounded-xl bg-stone-100 px-3 py-2 text-lg">
              {deduction ? (
                <>✅ Es deducible como <strong>{kindInfo(deduction.kind).label.toLowerCase()}</strong> ({deduction.label}).</>
              ) : (
                <>No es una deducción personal; la puedes anotar como gasto.</>
              )}
            </p>
            <p className="text-base text-stone-700">Revisa que el RFC de arriba sea el tuyo: solo se deduce lo que está a tu nombre.</p>
            {warnings.map((w) => (
              <p key={w} className="rounded-xl bg-amber-50 px-3 py-2 text-lg font-semibold text-amber-950 ring-2 ring-amber-700">⚠️ {w}</p>
            ))}

            {already ? (
              <p className="text-lg font-semibold text-red-900">Esta factura ya la habías anotado. No la agregamos otra vez.</p>
            ) : (
              <>
                <Choice selected={asExpense} onClick={() => setAsExpense((v) => !v)}>
                  {asExpense ? '☑️' : '⬜'} Anotarla como gasto
                </Choice>
                {asExpense && (
                  <div className="flex flex-col gap-3">
                    <label className="flex flex-col gap-2 text-lg font-semibold">
                      ¿De qué cuenta salió?
                      <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={select}>
                        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-2 text-lg font-semibold">
                      ¿En qué fue?
                      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={select}>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                      </select>
                    </label>
                  </div>
                )}
                {deduction && (
                  <Choice selected={asDeduction} onClick={() => setAsDeduction((v) => !v)}>
                    {asDeduction ? '☑️' : '⬜'} Anotarla como deducción de {invYear}
                  </Choice>
                )}
                {asDeduction && deduction?.kind === 'tuition' && (
                  <div className="flex flex-col gap-3">
                    <label className="flex flex-col gap-2 text-lg font-semibold">
                      ¿De qué alumno? (si quieres)
                      <input value={student} onChange={(e) => setStudent(e.target.value)} className={select} />
                    </label>
                    <fieldset className="flex flex-col gap-2">
                      <legend className="mb-1 text-lg font-semibold">Nivel escolar</legend>
                      {tuitionLevels.map((l) => (
                        <Choice key={l.level} selected={level === l.level} onClick={() => setLevel(l.level)}>{l.label}</Choice>
                      ))}
                    </fieldset>
                  </div>
                )}
                {formError && <p className="font-semibold text-red-900">{formError}</p>}
                <button type="button" onClick={save} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white">
                  Guardar la factura
                </button>
              </>
            )}
          </section>
        )}
      </div>

      <BigLink to={`/impuestos?anio=${year}`} icon="🧮" label={`Mis impuestos ${year}`} />
    </div>
  );
}
