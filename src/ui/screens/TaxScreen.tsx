import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts, type Account } from '../../repos/accounts';
import {
  addDeduction,
  deleteDeduction,
  getTaxYear,
  listDeductions,
  markFiled,
  markRefundPaid,
  markRefundRejected,
  retirementTransfers,
  undoRefund,
  unmarkFiled,
  type Deduction,
  type TaxYearRecord,
} from '../../repos/taxes';
import { syncBillReminders } from '../../bills/sync';
import { estimateAnnual, pprRoom } from '../../tax/calc';
import { taxYear, taxYears } from '../../tax/tables';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { MoneyInput } from '../MoneyInput';
import { kindInfo, useTaxYear } from '../taxText';
import { today } from '../useMonth';
import { useToast } from '../Toast';
import { BigAmount } from '../BigAmount';

/** Centavos a texto para un campo editable; cero se deja vacío. */
const toText = (c: number) => (c ? String(c / 100) : '');

/**
 * Pantalla "Mis impuestos" (`#/impuestos`, herramienta de Más): declaración anual de asalariados, cuánto te
 * saldría, deducciones, PPR y devolución.
 */
export function TaxScreen() {
  const db = useDb();
  const year = useTaxYear();
  const tables = taxYear(year);
  const [record, setRecord] = useState<TaxYearRecord | null>(null);
  const [deductions, setDeductions] = useState<Deduction[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  /** Lo que se pasó este año a PPR o Afore con "Pasar dinero". */
  const [moved, setMoved] = useState(0);
  const toast = useToast();

  /** Lee lo capturado del año y sus deducciones. */
  async function load() {
    const [r, d] = await Promise.all([getTaxYear(db, year), listDeductions(db, year)]);
    setRecord(r);
    setDeductions(d);
    setMoved(await retirementTransfers(db, year));
  }

  /** Anota como deducción de PPR lo que se pasó a PPR o Afore y aún no está anotado. */
  async function claimMoved(amount: number) {
    const date = year === Number(today().slice(0, 4)) ? today() : `${year}-12-31`;
    const deductionId = await addDeduction(db, { kind: 'retirement', amount, date, description: 'Desde Pasar dinero' });
    toast({ message: `Anotamos ${formatMoney(amount)} como deducción para tu retiro`, onUndo: () => undoMoved(deductionId) });
    await load();
  }

  // Deshacer puede llegar después de cambiar de año: recarga con el año que se ve en ese momento.
  const loadRef = useRef(load);
  loadRef.current = load;

  /** Quita la deducción recién anotada. */
  async function undoMoved(deductionId: string) {
    await deleteDeduction(db, deductionId);
    toast({ message: 'Listo, lo quitamos' });
    await loadRef.current();
  }

  useEffect(() => {
    load();
  }, [db, year]);

  const years = Object.keys(taxYears).map(Number);
  const q = `?anio=${year}`;

  if (!tables) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-3xl font-bold">Mis impuestos {year}</h1>
        <p className="text-xl">Todavía no tenemos las tablas del SAT para {year}. Actualiza Centavo cuando se publiquen.</p>
        <BigLink to={`/impuestos?anio=${years.at(-1)}`} icon="📅" label={`Ver ${years.at(-1)}`} />
      </div>
    );
  }
  if (!record) return null;

  const result = estimateAnnual(record, deductions, tables);
  const ppr = pprRoom(record, deductions, tables);
  const hasSalary = record.taxable > 0;
  const saved = result.taxWithoutDeductions - result.tax;
  const claimedRetirement = deductions.filter((d) => d.kind === 'retirement').reduce((s, d) => s + d.amount, 0);
  const missing = moved - claimedRetirement;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Mis impuestos {year}</h1>
      <p className="text-lg text-stone-700">
        Declaración anual de sueldos. Se presenta en abril de {year + 1}, a más tardar el 30.
      </p>

      {!hasSalary ? (
        <section className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-5 ring-2 ring-amber-600">
          <p className="text-xl font-semibold text-amber-950">
            Para saber si te regresan dinero, primero escribe lo que dice tu constancia de sueldos.
          </p>
          <BigLink to={`/impuestos/sueldo${q}`} icon="💼" label="Escribir lo de mi sueldo" primary />
        </section>
      ) : (
        <section aria-live="polite" className="flex flex-col gap-2 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-stone-200">
          {result.balance > 0 ? (
            <>
              <p className="text-lg">✅ Te saldría a favor, aproximadamente</p>
              <BigAmount className="text-emerald-900" text={formatMoney(result.balance)} />
              <p className="text-lg">Es dinero que el SAT te puede regresar si presentas tu declaración.</p>
            </>
          ) : result.balance < 0 ? (
            <>
              <p className="text-lg font-semibold text-red-900">⚠️ Tendrías que pagar, aproximadamente</p>
              <BigAmount className="text-red-900" text={formatMoney(-result.balance)} />
            </>
          ) : (
            <p className="text-2xl font-bold">Sales en ceros: ni pagas ni te regresan.</p>
          )}
          {saved > 0 && <p className="text-lg">Tus deducciones te ahorran {formatMoney(saved)} de impuesto.</p>}
          <p className={`text-lg ${result.mustFile ? 'font-semibold' : ''}`}>
            {result.mustFile
              ? '📌 Estás obligado a presentar la declaración.'
              : result.balance > 0
                ? 'No estás obligado a presentarla, pero te conviene para recuperar ese dinero.'
                : 'No estás obligado a presentarla.'}
          </p>
          <p className="text-stone-700">Es una estimación. El resultado oficial es el que te da el SAT al presentar.</p>
        </section>
      )}

      {hasSalary && (
        <BigLink to={`/impuestos/hoja${q}`} icon="📋" label="Hoja para tu declaración" detail="Todo lo que pide el SAT, renglón por renglón" detailTone="info" />
      )}

      <BigLink
        to={`/impuestos/sueldo${q}`}
        icon="💼"
        label="Lo de mi sueldo"
        detail={hasSalary ? `${formatMoney(record.taxable)} de sueldo y ${formatMoney(record.withheld)} de impuesto retenido` : undefined}
        detailTone="info"
      />

      {hasSalary && ppr.room > 0 && (
        <section className="rounded-2xl bg-sky-50 p-4 text-lg ring-2 ring-sky-700">
          🏦 Puedes poner hasta <strong>{formatMoney(ppr.room)}</strong> más en tu PPR {year === Number(today().slice(0, 4)) ? 'antes del 31 de diciembre ' : ''}
          y deducirlo. Te ahorrarías cerca de <strong>{formatMoney(ppr.saving)}</strong> de impuesto.
        </section>
      )}

      {missing > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4 text-lg ring-2 ring-sky-700">
          <p>
            🧓 Este año pasaste <strong>{formatMoney(moved)}</strong> a tu PPR o Afore, y tienes anotados{' '}
            {formatMoney(claimedRetirement)} como deducción para el retiro.
          </p>
          <p className="text-base text-stone-700">
            En la Afore solo se deduce la aportación complementaria de retiro; si fue ahorro de corto plazo, no lo anotes.
          </p>
          <button type="button" onClick={() => claimMoved(missing)} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white">
            Anotar {formatMoney(missing)} como deducción
          </button>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">Gastos que puedes deducir</h2>
        <div className="flex flex-col gap-1 rounded-2xl bg-surface p-4 text-lg ring-1 ring-stone-200">
          <p>
            Médicos, seguros y otros: usas {formatMoney(result.general)} de tu tope de {formatMoney(result.generalCap)}.
            {result.generalClaimed > result.general && ' ⚠️ Ya llegaste al tope; lo demás no cuenta.'}
          </p>
          <p>
            PPR: {formatMoney(result.retirement)} de {formatMoney(result.retirementCap)} posibles.
          </p>
          {result.tuitionClaimed > 0 && (
            <p>
              Colegiaturas: cuentan {formatMoney(result.tuition)} de {formatMoney(result.tuitionClaimed)}
              {result.tuition < result.tuitionClaimed ? ' (hay un tope por alumno y nivel)' : ''}.
            </p>
          )}
          {result.excludedCash > 0 && (
            <p className="font-semibold text-red-900">⚠️ {formatMoney(result.excludedCash)} en gastos médicos pagados en efectivo no cuentan.</p>
          )}
        </div>
        <BigLink to={`/impuestos/deduccion${q}`} icon="➕" label="Agregar un gasto deducible" />
        <BigLink to={`/impuestos/factura${q}`} icon="🧾" label="Traer una factura (XML)" detail="La lee en tu teléfono y te dice si es deducible" detailTone="info" />
        <ul className="flex flex-col gap-3">
          {deductions.map((d) => {
            const info = kindInfo(d.kind);
            return (
              <li key={d.id} className="flex flex-col gap-2 rounded-2xl bg-surface p-4 ring-1 ring-stone-200">
                <span className="money-row text-lg">
                  <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                    <span aria-hidden="true">{info.icon} </span>
                    {d.description || info.label}
                    {d.student ? ` · ${d.student}` : ''}
                  </span>
                  <span className="font-bold">{formatMoney(d.amount)}</span>
                </span>
                <span className="text-stone-700">
                  {fullDate(d.date)}
                  {d.paidCash && <span className="font-semibold text-red-900"> · Pagado en efectivo: no cuenta</span>}
                </span>
                {confirmId === d.id ? (
                  <span role="group" aria-label="¿Borrar este gasto?" className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDeduction(db, d.id);
                        setConfirmId(null);
                        await load();
                      }}
                      className="min-h-14 rounded-xl bg-red-800 px-3 text-lg font-bold text-white"
                    >
                      Sí, borrarlo
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} className="min-h-14 rounded-xl border-2 border-stone-400 bg-surface px-3 text-lg font-semibold">
                      No
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmId(d.id)} className="min-h-12 self-start rounded-xl border-2 border-stone-400 bg-surface px-4 text-lg font-semibold">
                    🗑️ Borrar
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <FilingSection
        record={record}
        estimate={hasSalary ? result.balance : 0}
        onChange={async () => {
          await load();
          void syncBillReminders(db, today());
        }}
      />

      {years.length > 1 && (
        <nav aria-label="Otros años" className="flex flex-wrap gap-3">
          {years.filter((y) => y !== year).map((y) => (
            <Link key={y} to={`/impuestos?anio=${y}`} className="min-h-12 rounded-xl border-2 border-stone-400 bg-surface px-4 py-2 text-lg font-semibold">
              Ver {y}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

/** Ya presenté / esperando devolución / ya me depositaron. */
function FilingSection({ record, estimate, onChange }: { record: TaxYearRecord; estimate: number; onChange: () => Promise<void> }) {
  const db = useDb();
  const [open, setOpen] = useState<'file' | 'paid' | null>(null);
  const [amountText, setAmountText] = useState('');
  const [error, setError] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState('');
  const year = record.year;

  useEffect(() => {
    listAccounts(db).then((a) => {
      setAccounts(a);
      setAccountId(a[0]?.id ?? '');
    });
  }, [db]);

  /** Abre el formulario de presentar o de depósito con el importe sugerido. */
  function start(what: 'file' | 'paid', amount: number) {
    setOpen(what);
    setAmountText(toText(Math.max(0, amount)));
    setError(false);
  }

  /** Guarda la declaración presentada o el depósito de la devolución. */
  async function submit() {
    const typed = amountText.trim() === '' ? 0 : parseAmount(amountText);
    if (typed === null || (open === 'paid' && !typed)) return setError(true);
    if (open === 'file') await markFiled(db, year, today(), typed);
    else await markRefundPaid(db, year, { amount: typed, date: today(), accountId });
    setOpen(null);
    await onChange();
  }

  const button = 'min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold';

  return (
    <section className="flex flex-col gap-3 border-t-2 border-stone-200 pt-6">
      <h2 className="text-2xl font-bold">Mi declaración {year}</h2>
      {!record.filedDate ? (
        open !== 'file' ? (
          <button type="button" onClick={() => start('file', estimate)} className={button}>📨 Ya presenté mi declaración</button>
        ) : (
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <MoneyInput
              label="¿Cuánto saldo a favor pediste que te regresaran?"
              value={amountText}
              onChange={(v) => { setAmountText(v); setError(false); }}
              hint="Viene en el acuse de tu declaración. Si te salió a pagar o en ceros, déjalo vacío."
              error={error && 'Escribe una cantidad, por ejemplo 4272 o deja vacío'}
              size="normal"
            />
            <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white">Guardar</button>
            <button type="button" onClick={() => setOpen(null)} className={button}>Cancelar</button>
          </form>
        )
      ) : (
        <>
          <p className="text-xl">✅ La presentaste el {fullDate(record.filedDate)}.</p>
          {record.refundStatus === 'waiting' && (
            <>
              <p className="rounded-2xl bg-amber-50 p-4 text-lg ring-2 ring-amber-600">
                ⏳ Esperando tu devolución de <strong>{formatMoney(record.filedBalance ?? 0)}</strong>. El SAT suele depositarla en
                unos días o semanas a la cuenta CLABE que pusiste en la declaración.
              </p>
              {open !== 'paid' ? (
                <>
                  <button type="button" onClick={() => start('paid', record.filedBalance ?? 0)} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white">
                    💰 Ya me depositaron
                  </button>
                  <button type="button" onClick={async () => { await markRefundRejected(db, year); await onChange(); }} className={button}>
                    Me la rechazaron
                  </button>
                </>
              ) : (
                <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                  <MoneyInput
                    label="¿Cuánto te depositaron?"
                    value={amountText}
                    onChange={(v) => { setAmountText(v); setError(false); }}
                    error={error && 'Escribe una cantidad mayor a cero'}
                    size="normal"
                  />
                  {accounts.length > 1 && (
                    <label className="flex flex-col gap-2 text-xl font-semibold">
                      ¿En qué cuenta?
                      <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl font-normal">
                        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </label>
                  )}
                  <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white">Guardar</button>
                  <button type="button" onClick={() => setOpen(null)} className={button}>Cancelar</button>
                </form>
              )}
            </>
          )}
          {record.refundStatus === 'paid' && (
            <p className="text-xl">💰 Te depositaron {formatMoney(record.refundAmount ?? 0)} el {fullDate(record.refundDate!)}. Lo sumamos a tus ingresos.</p>
          )}
          {record.refundStatus === 'rejected' && (
            <p className="text-lg">
              ❌ Te rechazaron la devolución. El motivo llega a tu buzón tributario en el sitio del SAT. Puedes pedirla de nuevo con una
              solicitud de devolución.
            </p>
          )}
          {(record.refundStatus === 'paid' || record.refundStatus === 'rejected') && (
            <button type="button" onClick={async () => { await undoRefund(db, year); await onChange(); }} className={button}>
              Me equivoqué: sigo esperando
            </button>
          )}
          {record.refundStatus !== 'paid' && (
            <button type="button" onClick={async () => { await unmarkFiled(db, year); await onChange(); }} className="min-h-12 self-start text-lg font-semibold text-stone-700 underline">
              Me equivoqué: todavía no la presento
            </button>
          )}
        </>
      )}
    </section>
  );
}
