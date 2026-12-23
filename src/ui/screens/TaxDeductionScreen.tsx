import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { parseAmount } from '../../money/money';
import { addDeduction } from '../../repos/taxes';
import type { DeductionKind } from '../../tax/calc';
import type { TuitionLevel } from '../../tax/tables';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { deductionKinds, kindInfo, tuitionLevels, useTaxYear } from '../taxText';
import { today } from '../useMonth';

/**
 * Pantalla para agregar una deducción personal del año (`#/impuestos/deduccion?anio=`): tipo, importe y fecha.
 * En gastos médicos pregunta si se pagó en efectivo (no cuenta) y en colegiaturas el alumno y el nivel.
 */
export function TaxDeductionScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const year = useTaxYear();
  const ids = useId();
  const now = today();
  const [kind, setKind] = useState<DeductionKind | null>(null);
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState(now.startsWith(String(year)) ? now : `${year}-12-31`);
  const [description, setDescription] = useState('');
  const [paidCash, setPaidCash] = useState(false);
  const [student, setStudent] = useState('');
  const [level, setLevel] = useState<TuitionLevel | null>(null);
  const [errors, setErrors] = useState<{ kind?: boolean; amount?: boolean; date?: boolean; level?: boolean }>({});

  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    const bad = {
      kind: !kind,
      amount: !amount,
      date: !date.startsWith(String(year)),
      level: kind === 'tuition' && !level,
    };
    setErrors(bad);
    if (Object.values(bad).some(Boolean) || !kind || !amount) return;
    await addDeduction(db, {
      kind,
      amount,
      date,
      description,
      paidCash: kind === 'medical' && paidCash,
      student: kind === 'tuition' ? student : undefined,
      level: kind === 'tuition' ? level! : undefined,
    });
    navigate(`/impuestos?anio=${year}`);
  }

  const input = 'min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-2xl outline-none focus:border-emerald-800';

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Gasto deducible de {year}</h1>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">¿Qué pagaste?</legend>
        {errors.kind && <p className="font-semibold text-red-900">Elige qué pagaste</p>}
        {deductionKinds.map((d) => (
          <Choice key={d.kind} selected={kind === d.kind} onClick={() => { setKind(d.kind); setErrors((er) => ({ ...er, kind: false })); }}>
            <span aria-hidden="true" className="text-2xl">{d.icon}</span>
            <span className="min-w-0 flex-1 text-left [overflow-wrap:anywhere]">{d.label}</span>
          </Choice>
        ))}
      </fieldset>

      {kind && <p className="rounded-2xl bg-sky-50 p-4 text-lg ring-2 ring-sky-700">ℹ️ {kindInfo(kind).hint}</p>}

      <MoneyInput
        label="¿Cuánto pagaste?"
        value={amountText}
        onChange={(v) => { setAmountText(v); setErrors((er) => ({ ...er, amount: false })); }}
        hint="El total de la factura."
        error={errors.amount && 'Escribe una cantidad mayor a cero, por ejemplo 850'}
        size="normal"
      />

      {kind === 'medical' && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-xl font-semibold">¿Cómo lo pagaste?</legend>
          <div className="grid grid-cols-2 gap-3">
            <Choice selected={!paidCash} onClick={() => setPaidCash(false)}>💳 Tarjeta o transferencia</Choice>
            <Choice selected={paidCash} onClick={() => setPaidCash(true)}>💵 Efectivo</Choice>
          </div>
          {paidCash && <p className="font-semibold text-red-900">⚠️ Pagado en efectivo no se puede deducir. Lo guardamos para que lo tengas, pero no cuenta.</p>}
        </fieldset>
      )}

      {kind === 'tuition' && (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${ids}-st`} className="text-xl font-semibold">Nombre del alumno</label>
            <input id={`${ids}-st`} value={student} onChange={(e) => setStudent(e.target.value)} className={input} />
          </div>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xl font-semibold">¿En qué nivel?</legend>
            {errors.level && <p className="font-semibold text-red-900">Elige el nivel</p>}
            <div className="grid grid-cols-2 gap-3">
              {tuitionLevels.map((l) => (
                <Choice key={l.level} selected={level === l.level} onClick={() => { setLevel(l.level); setErrors((er) => ({ ...er, level: false })); }}>
                  {l.label}
                </Choice>
              ))}
            </div>
          </fieldset>
        </>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor={`${ids}-date`} className="text-xl font-semibold">¿Cuándo lo pagaste?</label>
        <input
          id={`${ids}-date`}
          type="date"
          min={`${year}-01-01`}
          max={`${year}-12-31`}
          value={date}
          onChange={(e) => { setDate(e.target.value); setErrors((er) => ({ ...er, date: false })); }}
          aria-invalid={errors.date || undefined}
          className={input}
        />
        {errors.date && <p className="font-semibold text-red-900">Elige una fecha de {year}</p>}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${ids}-desc`} className="text-xl font-semibold">Nota (si quieres)</label>
        <input id={`${ids}-desc`} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Por ejemplo: Dentista Dra. López" className={input} />
      </div>

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">Guardar</button>
    </form>
  );
}
