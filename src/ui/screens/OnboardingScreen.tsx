import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { addMonths } from '../../bills/dates';
import { parseAmount } from '../../money/money';
import { listAccounts, type Account } from '../../repos/accounts';
import { addGoal } from '../../repos/goals';
import { onboardingStep, saveAccountsStep, saveSalaryStep, setOnboardingStep } from '../../repos/onboarding';
import type { Frequency } from '../../recurring/dates';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { today } from '../useMonth';

/** 0 = pantalla de bienvenida, 1 a 3 = las preguntas, 4 = terminado. */
type Step = 0 | 1 | 2 | 3 | 4;

/**
 * Primer uso: tres preguntas para que la app no abra vacía. Cada paso se guarda al avanzar,
 * se puede saltar, y todo se puede cambiar después.
 */
export function OnboardingScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step | null>(null);

  useEffect(() => {
    onboardingStep(db).then((s) => {
      if (s === 'done') navigate('/', { replace: true });
      else setStep(s === 1 ? 0 : s);
    });
  }, [db, navigate]);

  /** Marca la bienvenida como hecha y lleva a Inicio. */
  async function finish() {
    await setOnboardingStep(db, 'done');
    navigate('/', { replace: true });
  }

  /** Salta al paso `next` guardándolo, para retomar ahí si se cierra la app. */
  async function skipTo(next: 2 | 3 | 4) {
    if (next === 4) await setOnboardingStep(db, 'done');
    else await setOnboardingStep(db, next);
    setStep(next);
  }

  if (step === null) return null;
  if (step === 0) return <Welcome onStart={() => setStep(1)} onSkip={finish} />;
  if (step === 1) return <AccountsStep onDone={() => setStep(2)} onSkip={() => skipTo(2)} />;
  if (step === 2) return <SalaryStep onDone={() => setStep(3)} onSkip={() => skipTo(3)} />;
  if (step === 3) return <GoalStep onDone={() => skipTo(4)} onSkip={() => skipTo(4)} />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">¡Listo! 🎉</h1>
      <p className="text-xl">
        Ya puedes empezar. Cuando gastes algo, toca <strong>Registrar un gasto</strong>. Todo lo que contestaste lo puedes cambiar
        después en Mis cuentas, Pagos e ingresos fijos y Mis metas.
      </p>
      <button type="button" onClick={finish} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        Ir al inicio
      </button>
    </div>
  );
}

/** Primera pantalla: qué es Centavo y dos botones, empezar o ir directo al inicio. */
function Welcome({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Te damos la bienvenida a Centavo</h1>
      <p className="text-xl">Te ayuda a saber en qué se va tu dinero y a ahorrar para lo que quieres.</p>
      <p className="rounded-2xl bg-white p-5 text-xl ring-1 ring-stone-200">
        🔒 Tus datos se quedan solo en este teléfono. Centavo no usa Internet ni te pide cuenta.
      </p>
      <p className="text-xl">Te hago 3 preguntas rápidas para dejarla lista. Toma unos 2 minutos.</p>
      <button type="button" onClick={onStart} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        Empezar
      </button>
      <button type="button" onClick={onSkip} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold">
        Ahora no, ir al inicio
      </button>
    </div>
  );
}

/** Marco común de cada paso: "Paso n de 3", título, explicación, el formulario y el botón de saltar. */
function StepFrame({
  n,
  title,
  intro,
  onSubmit,
  onSkip,
  children,
}: {
  n: 1 | 2 | 3;
  title: string;
  intro: string;
  onSubmit: (e: FormEvent) => void;
  onSkip: () => void;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <p className="text-lg font-semibold text-stone-700">Paso {n} de 3</p>
      <h1 className="-mt-4 text-3xl font-bold">{title}</h1>
      <p className="text-xl">{intro}</p>
      {children}
      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        Siguiente
      </button>
      <button type="button" onClick={onSkip} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold">
        Saltar este paso
      </button>
    </form>
  );
}

/** Pregunta de sí o no con dos botones grandes. */
function YesNo({ legend, value, onChange }: { legend: string; value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-xl font-semibold">{legend}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Choice selected={value === true} onClick={() => onChange(true)}>Sí</Choice>
        <Choice selected={value === false} onClick={() => onChange(false)}>No</Choice>
      </div>
    </fieldset>
  );
}

/** Campo de texto grande con su etiqueta. */
function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xl font-semibold">{label}</label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl"
      />
    </div>
  );
}

/** Campo para un día del mes (1 a 31) con ayuda y mensaje de error. */
function DayField({ label, hint, value, onChange, error }: { label: string; hint: string; value: string; onChange: (v: string) => void; error?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xl font-semibold">{label}</label>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 2))}
        aria-describedby={`${id}-hint`}
        aria-invalid={error || undefined}
        className="min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-3xl font-bold"
      />
      <p id={`${id}-hint`} className={error ? 'font-semibold text-red-800' : 'text-stone-600'}>
        {error ? 'Escribe un día del 1 al 31, o déjalo vacío' : hint}
      </p>
    </div>
  );
}

/** Vacío cuenta como cero; si escribió algo que no es cantidad, es error. */
function amountOrZero(text: string): number | null {
  return text.trim() === '' ? 0 : parseAmount(text);
}

/** Día opcional: vacío → null; 1 a 31 → el número; otra cosa → undefined (error). */
function optionalDay(text: string): number | null | undefined {
  if (text === '') return null;
  const d = Number(text);
  return d >= 1 && d <= 31 ? d : undefined;
}

/** Paso 1: cuánto dinero tienes hoy en efectivo, banco y tarjeta. */
function AccountsStep({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const db = useDb();
  const [cashText, setCashText] = useState('');
  const [hasBank, setHasBank] = useState<boolean | null>(null);
  const [bankName, setBankName] = useState('Banco');
  const [bankText, setBankText] = useState('');
  const [hasCard, setHasCard] = useState<boolean | null>(null);
  const [cardName, setCardName] = useState('Tarjeta de crédito');
  const [owedText, setOwedText] = useState('');
  const [cutText, setCutText] = useState('');
  const [payText, setPayText] = useState('');
  const [errors, setErrors] = useState<Record<string, boolean>>({});

  async function save(e: FormEvent) {
    e.preventDefault();
    const cash = amountOrZero(cashText);
    const bank = amountOrZero(bankText);
    const owed = amountOrZero(owedText);
    const cut = optionalDay(cutText);
    const pay = optionalDay(payText);
    const bad = {
      cash: cash === null,
      bank: !!hasBank && bank === null,
      owed: !!hasCard && owed === null,
      cut: !!hasCard && cut === undefined,
      pay: !!hasCard && pay === undefined,
    };
    setErrors(bad);
    if (Object.values(bad).some(Boolean)) return;
    await saveAccountsStep(db, {
      cash: cash!,
      bank: hasBank ? { name: bankName.trim(), balance: bank! } : undefined,
      card: hasCard ? { name: cardName.trim(), owed: owed!, statementDay: cut ?? null, paymentDay: pay ?? null } : undefined,
    });
    onDone();
  }

  const amountError = 'Escribe solo la cantidad, por ejemplo 1500';
  return (
    <StepFrame n={1} title="Tu dinero de hoy" intro="Así Centavo sabe cuánto tienes y dónde. Si no sabes la cantidad exacta, pon una aproximada." onSubmit={save} onSkip={onSkip}>
      <MoneyInput label="¿Cuánto dinero en efectivo tienes hoy?" value={cashText} onChange={setCashText} size="normal" hint="Lo que traes en la cartera y en casa" error={errors.cash && amountError} />
      <YesNo legend="¿Tienes cuenta de banco o tarjeta de débito?" value={hasBank} onChange={setHasBank} />
      {hasBank && (
        <div className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
          <TextField label="¿Cómo le llamas a esa cuenta?" value={bankName} onChange={setBankName} />
          <MoneyInput label="¿Cuánto tiene hoy?" value={bankText} onChange={setBankText} size="normal" hint="Lo ves en la app del banco o en el cajero" error={errors.bank && amountError} />
        </div>
      )}
      <YesNo legend="¿Tienes tarjeta de crédito?" value={hasCard} onChange={setHasCard} />
      {hasCard && (
        <div className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
          <TextField label="¿Cómo le llamas a la tarjeta?" value={cardName} onChange={setCardName} />
          <MoneyInput label="¿Cuánto debes hoy?" value={owedText} onChange={setOwedText} size="normal" hint="Si no debes nada, déjalo vacío" error={errors.owed && amountError} />
          <DayField label="Día de corte" hint="Viene en tu estado de cuenta. Si no lo sabes, déjalo vacío." value={cutText} onChange={(v) => { setCutText(v); setErrors((er) => ({ ...er, cut: false })); }} error={errors.cut} />
          <DayField label="Día límite de pago" hint="El último día para pagar sin intereses." value={payText} onChange={(v) => { setPayText(v); setErrors((er) => ({ ...er, pay: false })); }} error={errors.pay} />
        </div>
      )}
    </StepFrame>
  );
}

/** Paso 2: tu sueldo, cada cuándo llega y a qué cuenta; queda como ingreso fijo. */
function SalaryStep({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const db = useDb();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [hasSalary, setHasSalary] = useState<boolean | null>(null);
  const [amountText, setAmountText] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('biweekly');
  const [dayText, setDayText] = useState('');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ amount?: boolean; day?: boolean }>({});

  useEffect(() => {
    listAccounts(db).then((list) => {
      const own = list.filter((a) => a.type === 'cash' || a.type === 'debit');
      setAccounts(own);
      // Lo normal es que la nómina llegue al banco.
      setAccountId(own.find((a) => a.type === 'debit')?.id ?? own[0]?.id ?? null);
    });
  }, [db]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!hasSalary) {
      onSkip();
      return;
    }
    const amount = parseAmount(amountText);
    const day = Number(dayText);
    const bad = { amount: !amount, day: frequency === 'monthly' && !(day >= 1 && day <= 31) };
    setErrors(bad);
    if (bad.amount || bad.day || !amount || !accountId) return;
    await saveSalaryStep(db, { amount, frequency, day: frequency === 'monthly' ? day : 0, accountId }, today());
    onDone();
  }

  return (
    <StepFrame n={2} title="Tu sueldo" intro="Si te pagan un sueldo, Centavo lo anota solo cada vez que te llega. Así no tienes que acordarte." onSubmit={save} onSkip={onSkip}>
      <YesNo legend="¿Te pagan un sueldo?" value={hasSalary} onChange={setHasSalary} />
      {hasSalary && (
        <>
          <MoneyInput
            label="¿Cuánto te depositan cada vez?"
            value={amountText}
            onChange={(v) => {
              setAmountText(v);
              setErrors((er) => ({ ...er, amount: false }));
            }}
            size="normal"
            hint="Lo que sí te llega, ya con descuentos"
            error={errors.amount && 'Escribe una cantidad mayor a cero'}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xl font-semibold">¿Cada cuándo te pagan?</legend>
            <div className="grid grid-cols-2 gap-3">
              <Choice selected={frequency === 'biweekly'} onClick={() => setFrequency('biweekly')}>Cada quincena</Choice>
              <Choice selected={frequency === 'monthly'} onClick={() => setFrequency('monthly')}>Cada mes</Choice>
            </div>
            {frequency === 'biweekly' && <p className="text-lg text-stone-700">Se anota el 15 y el último día de cada mes.</p>}
          </fieldset>
          {frequency === 'monthly' && (
            <DayField label="¿Qué día del mes?" hint="Del 1 al 31" value={dayText} onChange={(v) => { setDayText(v); setErrors((er) => ({ ...er, day: false })); }} error={errors.day} />
          )}
          {accounts.length > 1 && (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-xl font-semibold">¿Dónde te llega?</legend>
              <div className="grid grid-cols-2 gap-3">
                {accounts.map((a) => (
                  <Choice key={a.id} selected={a.id === accountId} onClick={() => setAccountId(a.id)}>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{a.name}</span>
                  </Choice>
                ))}
              </div>
            </fieldset>
          )}
        </>
      )}
    </StepFrame>
  );
}

/** Metas que se ofrecen en la bienvenida: casa, fondo de emergencia u otra. */
type GoalChoice = 'home' | 'emergency' | 'other';
/** Plazos que se ofrecen para la meta, en años. */
const horizons = [1, 2, 3, 5];

/** Paso 3: primera meta (casa u otra) con su plazo. */
function GoalStep({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const db = useDb();
  const [choice, setChoice] = useState<GoalChoice | null>(null);
  const [name, setName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [years, setYears] = useState(3);
  const [errors, setErrors] = useState<{ choice?: boolean; amount?: boolean }>({});

  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    const bad = { choice: !choice, amount: !!choice && !amount };
    setErrors(bad);
    if (bad.choice || bad.amount || !choice || !amount) return;
    const now = today();
    const targetDate = addMonths(now, years * 12, Number(now.slice(8)));
    if (choice === 'home') {
      await addGoal(db, { kind: 'home', name: 'Comprar mi casa', homePrice: amount, downPaymentPct: 10, closingCostsPct: 6, targetDate });
    } else {
      const goalName = choice === 'emergency' ? 'Fondo para emergencias' : name.trim() || 'Mi meta';
      await addGoal(db, { kind: 'general', name: goalName, icon: choice === 'emergency' ? '🛟' : undefined, targetAmount: amount, targetDate });
    }
    onDone();
  }

  return (
    <StepFrame n={3} title="Tu primera meta" intro="Ponerle nombre y fecha a lo que quieres ayuda a ahorrar. Centavo te dice cuánto apartar cada quincena." onSubmit={save} onSkip={onSkip}>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">¿Para qué quieres ahorrar?</legend>
        {errors.choice && <p className="font-semibold text-red-800">Elige una opción, o toca Saltar este paso</p>}
        <div className="grid grid-cols-1 gap-3">
          <Choice selected={choice === 'home'} onClick={() => { setChoice('home'); setErrors({}); }}>
            <span aria-hidden="true" className="text-2xl">🏡</span> Comprar mi casa
          </Choice>
          <Choice selected={choice === 'emergency'} onClick={() => { setChoice('emergency'); setErrors({}); }}>
            <span aria-hidden="true" className="text-2xl">🛟</span> Un fondo para emergencias
          </Choice>
          <Choice selected={choice === 'other'} onClick={() => { setChoice('other'); setErrors({}); }}>
            <span aria-hidden="true" className="text-2xl">🎯</span> Otra cosa
          </Choice>
        </div>
      </fieldset>
      {choice === 'other' && <TextField label="¿Qué quieres lograr?" value={name} onChange={setName} />}
      {choice && (
        <>
          <MoneyInput
            label={choice === 'home' ? '¿Cuánto cuesta, más o menos, la casa que quieres?' : '¿Cuánto quieres juntar?'}
            value={amountText}
            onChange={(v) => {
              setAmountText(v);
              setErrors((er) => ({ ...er, amount: false }));
            }}
            size="normal"
            hint={
              choice === 'home'
                ? 'Calculamos el enganche (10 %) y los gastos de escrituración (6 %). Lo puedes ajustar después.'
                : choice === 'emergency'
                  ? 'Lo recomendable es lo que gastas en 3 a 6 meses'
                  : 'Por ejemplo 20000'
            }
            error={errors.amount && 'Escribe una cantidad mayor a cero'}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xl font-semibold">¿En cuánto tiempo?</legend>
            <div className="grid grid-cols-4 gap-3">
              {horizons.map((y) => (
                <Choice key={y} selected={years === y} onClick={() => setYears(y)}>
                  {y} {y === 1 ? 'año' : 'años'}
                </Choice>
              ))}
            </div>
          </fieldset>
        </>
      )}
    </StepFrame>
  );
}
