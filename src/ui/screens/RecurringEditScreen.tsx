import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { parseAmount } from '../../money/money';
import { showMoney } from '../privacy';
import { listAccounts, type Account } from '../../repos/accounts';
import { listCategories, type Category } from '../../repos/categories';
import {
  addRecurring,
  deleteRecurring,
  getRecurring,
  setRecurringActive,
  updateRecurring,
  type Recurring,
} from '../../repos/recurring';
import { fillFortnights, isDate, type Frequency } from '../../recurring/dates';
import { weekdayName } from '../recurringText';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { today } from '../useMonth';
import { syncBillReminders } from '../../bills/sync';

/** Si el fijo es un pago (sale) o un ingreso (entra). */
type Kind = 'expense' | 'income';

/** Las formas de repetirse que se ofrecen, en orden. La de calendario ocupa todo el renglón. */
const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'monthly', label: 'Cada mes' },
  { value: 'biweekly', label: 'Cada quincena' },
  { value: 'fortnightly', label: 'Cada 14 días' },
  { value: 'weekly', label: 'Cada semana' },
];

/** Alta y cambio de un pago o ingreso fijo. Pregunta lo mínimo: qué, cuánto, en qué y cuándo. */
export function RecurringEditScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { id } = useParams();
  const ids = useId();
  const [existing, setExisting] = useState<Recurring | null>(null);
  const [kind, setKind] = useState<Kind>('expense');
  const [name, setName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [dayText, setDayText] = useState('');
  /** Fecha de referencia para cada semana y cada 14 días. */
  const [startDate, setStartDate] = useState('');
  /** Fechas del calendario propio, en el orden en que se ven; una vacía es un renglón sin llenar. */
  const [dates, setDates] = useState<string[]>(['']);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [errors, setErrors] = useState<{ name?: boolean; amount?: boolean; category?: boolean; day?: boolean; dates?: boolean }>({});
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    listAccounts(db).then((list) => {
      setAccounts(list);
      setAccountId((current) => current ?? list[0]?.id ?? null);
    });
    if (!id) return;
    getRecurring(db, id).then((r) => {
      if (!r) return;
      setExisting(r);
      setKind(r.kind);
      setName(r.name);
      setAmountText((r.amount / 100).toFixed(2).replace(/\.00$/, ''));
      setCategoryId(r.categoryId);
      setAccountId(r.accountId);
      setFrequency(r.frequency);
      setDayText(r.frequency === 'monthly' ? String(r.day) : '');
      if (r.frequency === 'weekly' || r.frequency === 'fortnightly') setStartDate(r.nextDate ?? '');
      // Las fechas que ya pasaron no se enseñan: solo estorban para corregir las que faltan.
      const pending = r.dates.filter((d) => d >= today());
      if (r.frequency === 'calendar' && pending.length) setDates(pending);
    });
  }, [db, id]);

  useEffect(() => {
    // Si el fijo ya usa una categoría escondida, se ofrece también, para no perderla de vista al cambiar otra cosa.
    listCategories(db, kind, { includeArchived: true }).then((list) =>
      setCategories(list.filter((c) => !c.archived || c.id === existing?.categoryId)),
    );
  }, [db, kind, existing]);

  /** Al cambiar entre pago e ingreso se borra la categoría; un ingreso suele ser quincenal. */
  function pickKind(k: Kind) {
    if (k === kind) return;
    setKind(k);
    setCategoryId(null);
    if (k === 'income') setFrequency('biweekly');
  }

  /** Cambia las fechas del calendario y quita el error. */
  function changeDates(list: string[]) {
    setDates(list.length ? list : ['']);
    setErrors((er) => ({ ...er, dates: false }));
  }

  /** Valida, guarda y regresa a la lista. Los avisos se reprograman porque cambia la predicción. */
  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    const day = Number(dayText);
    const everyDays = frequency === 'weekly' || frequency === 'fortnightly';
    const filled = everyDays ? [startDate] : dates.filter(Boolean);
    const bad = {
      name: !name.trim(),
      amount: !amount,
      category: !categoryId,
      day: frequency === 'monthly' && (!Number.isInteger(day) || day < 1 || day > 31),
      dates: (everyDays && !isDate(startDate)) || (frequency === 'calendar' && !filled.some((d) => d >= today())),
    };
    setErrors(bad);
    if (bad.name || bad.amount || bad.category || bad.day || bad.dates || !amount || !categoryId || !accountId) return;
    const input = { kind, name, amount, accountId, categoryId, frequency, day: frequency === 'monthly' ? day : 0, dates: filled };
    if (existing) await updateRecurring(db, existing.id, input, today());
    else await addRecurring(db, input, today());
    void syncBillReminders(db, today());
    navigate('/fijos', { state: { saved: `Guardado: ${name.trim()}, ${showMoney(amount)}.` } });
  }

  /** Cambia cada cuándo se repite; un error de fechas de la forma anterior ya no aplica. */
  function pickFrequency(f: Frequency) {
    setFrequency(f);
    setErrors((er) => ({ ...er, day: false, dates: false }));
  }

  /** Pausa (deja de anotarse) o reanuda desde hoy, sin anotar lo de la pausa. */
  async function togglePause() {
    if (!existing) return;
    await setRecurringActive(db, existing.id, !existing.active, today());
    void syncBillReminders(db, today());
    navigate('/fijos', {
      state: { saved: existing.active ? `${existing.name} quedó en pausa.` : `${existing.name} se vuelve a anotar desde hoy.` },
    });
  }

  /** Quita la regla; lo que ya se anotó se queda. */
  async function remove() {
    if (!existing) return;
    await deleteRecurring(db, existing.id);
    void syncBillReminders(db, today());
    navigate('/fijos', { state: { saved: `Quitamos ${existing.name}. Lo que ya estaba anotado se queda.` } });
  }

  const input = 'min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl font-normal';

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{existing ? 'Cambiar pago o ingreso fijo' : 'Nuevo pago o ingreso fijo'}</h1>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">¿Es dinero que sale o que entra?</legend>
        <div className="grid grid-cols-2 gap-3">
          <Choice selected={kind === 'expense'} onClick={() => pickKind('expense')}>
            <span aria-hidden="true" className="text-2xl">➖</span> Sale (un pago)
          </Choice>
          <Choice selected={kind === 'income'} onClick={() => pickKind('income')}>
            <span aria-hidden="true" className="text-2xl">➕</span> Entra (un ingreso)
          </Choice>
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${ids}-name`} className="text-xl font-semibold">¿Cómo le llamas?</label>
        <input
          id={`${ids}-name`}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setErrors((er) => ({ ...er, name: false }));
          }}
          aria-describedby={`${ids}-name-hint`}
          aria-invalid={errors.name || undefined}
          autoComplete="off"
          className={input}
        />
        <p id={`${ids}-name-hint`} className={errors.name ? 'font-semibold text-red-900' : 'text-stone-600'}>
          {errors.name ? 'Escribe un nombre' : kind === 'income' ? 'Por ejemplo: Nómina' : 'Por ejemplo: Renta o Netflix'}
        </p>
      </div>

      <MoneyInput
        label="¿De cuánto es?"
        value={amountText}
        onChange={(v) => {
          setAmountText(v);
          setErrors((er) => ({ ...er, amount: false }));
        }}
        hint="Escribe la cantidad, por ejemplo 7500"
        error={errors.amount && 'Escribe una cantidad mayor a cero'}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{kind === 'income' ? '¿Qué tipo de ingreso es?' : '¿En qué se va?'}</legend>
        {errors.category && <p className="font-semibold text-red-900">Elige una opción</p>}
        <div className="grid grid-cols-2 gap-3">
          {categories.map((c) => (
            <Choice
              key={c.id}
              selected={c.id === categoryId}
              onClick={() => {
                setCategoryId(c.id);
                setErrors((er) => ({ ...er, category: false }));
              }}
            >
              <span aria-hidden="true" className="text-2xl">{c.icon}</span>
              <span className="min-w-0 flex-1 text-left hyphens-auto [overflow-wrap:anywhere]">{c.name}</span>
            </Choice>
          ))}
        </div>
      </fieldset>

      {accounts.length > 1 && (
        <label className="flex flex-col gap-2 text-xl font-semibold">
          {kind === 'income' ? '¿A qué cuenta llega?' : '¿De qué cuenta sale?'}
          <select value={accountId ?? ''} onChange={(e) => setAccountId(e.target.value)} className={input}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </label>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">¿Cada cuándo?</legend>
        <div className="grid grid-cols-2 gap-3">
          {FREQUENCIES.map((f) => (
            <Choice key={f.value} selected={frequency === f.value} onClick={() => pickFrequency(f.value)}>{f.label}</Choice>
          ))}
          <div className="col-span-2 grid">
            <Choice selected={frequency === 'calendar'} onClick={() => pickFrequency('calendar')}>
              <span aria-hidden="true" className="text-2xl">🗓️</span> En las fechas que yo diga
            </Choice>
          </div>
        </div>
        {frequency === 'biweekly' && <p className="text-lg text-stone-700">Se anota el 15 y el último día de cada mes.</p>}
      </fieldset>

      {frequency === 'monthly' && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-day`} className="text-xl font-semibold">¿Qué día del mes?</label>
          <input
            id={`${ids}-day`}
            inputMode="numeric"
            value={dayText}
            onChange={(e) => {
              setDayText(e.target.value.replace(/\D/g, '').slice(0, 2));
              setErrors((er) => ({ ...er, day: false }));
            }}
            aria-describedby={`${ids}-day-hint`}
            aria-invalid={errors.day || undefined}
            className="min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-3xl font-bold"
          />
          <p id={`${ids}-day-hint`} className={errors.day ? 'font-semibold text-red-900' : 'text-stone-600'}>
            {errors.day ? 'Escribe un día del 1 al 31' : 'Del 1 al 31. Si el mes es más corto, se anota el último día.'}
          </p>
        </div>
      )}

      {(frequency === 'weekly' || frequency === 'fortnightly') && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-start`} className="text-xl font-semibold">¿Qué día toca el siguiente?</label>
          <input
            id={`${ids}-start`}
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setErrors((er) => ({ ...er, dates: false }));
            }}
            aria-describedby={`${ids}-start-hint`}
            aria-invalid={errors.dates || undefined}
            className={input}
          />
          <p id={`${ids}-start-hint`} className={errors.dates ? 'font-semibold text-red-900' : 'text-stone-600'}>
            {errors.dates
              ? 'Elige una fecha'
              : `Desde ahí se anota cada ${frequency === 'weekly' ? '7' : '14'} días${isDate(startDate) ? `, siempre en ${weekdayName(startDate)}` : ''}.`}
          </p>
        </div>
      )}

      {frequency === 'calendar' && (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-2 text-xl font-semibold">{kind === 'income' ? '¿Qué días te pagan?' : '¿Qué días se paga?'}</legend>
          <p id={`${ids}-dates-hint`} className={errors.dates ? 'font-semibold text-red-900' : 'text-lg text-stone-700'}>
            {errors.dates
              ? 'Escribe por lo menos una fecha de hoy en adelante'
              : 'Cópialas del calendario de tu trabajo. Escribe la primera, llena las demás cada 14 días y corrige las que cambien. Las que ya pasaron no se anotan.'}
          </p>
          <ol className="flex flex-col gap-2">
            {dates.map((d, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label={`Fecha ${i + 1}`}
                  aria-describedby={`${ids}-dates-hint`}
                  aria-invalid={errors.dates || undefined}
                  value={d}
                  onChange={(e) => changeDates(dates.map((x, j) => (j === i ? e.target.value : x)))}
                  className={`${input} min-w-0 flex-1 basis-40`}
                />
                <span className="shrink-0 text-lg text-stone-700">{isDate(d) ? weekdayName(d).slice(0, 3) : ''}</span>
                <button
                  type="button"
                  aria-label={`Quitar fecha ${i + 1}`}
                  onClick={() => changeDates(dates.filter((_, j) => j !== i))}
                  className="min-h-16 shrink-0 px-1 text-lg font-semibold text-stone-700 underline"
                >
                  Quitar
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => changeDates([...dates, ''])}
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold"
          >
            ➕ Agregar otra fecha
          </button>
          {dates.some(isDate) && (
            <button
              type="button"
              onClick={() => changeDates(fillFortnights(dates.filter(isDate)))}
              className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold"
            >
              🗓️ Llenar el año cada 14 días
            </button>
          )}
        </fieldset>
      )}

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        Guardar
      </button>

      {existing && (
        <section className="flex flex-col gap-3 border-t-2 border-stone-200 pt-6">
          <button type="button" onClick={togglePause} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
            {existing.active ? '⏸️ Pausar (no anotar por ahora)' : '▶️ Volver a anotarlo'}
          </button>
          {!confirmRemove ? (
            <button type="button" onClick={() => setConfirmRemove(true)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
              🗑️ Quitar
            </button>
          ) : (
            <div role="group" aria-label="Quitar" className="flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700">
              <p className="text-xl font-semibold text-red-900">¿Quitar {existing.name}? Ya no se anotará. Lo que ya está anotado se queda.</p>
              <button type="button" onClick={remove} className="min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white">
                Sí, quitar
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
                No, dejarlo
              </button>
            </div>
          )}
        </section>
      )}
    </form>
  );
}
