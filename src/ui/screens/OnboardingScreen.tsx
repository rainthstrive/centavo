import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { addMonths } from '../../bills/dates';
import { parseAmount } from '../../money/money';
import { addGoal } from '../../repos/goals';
import { onboardingStep, saveCashStep, savedPurposes, savePurposeStep, setOnboardingStep, type Purpose } from '../../repos/onboarding';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { useTools } from '../ToolsContext';
import { today } from '../useMonth';

/** 0 = pantalla de bienvenida, 1 a 3 = las preguntas, 4 = terminado. */
type Step = 0 | 1 | 2 | 3 | 4;

/**
 * Primer uso: dos preguntas (tres si quiere ahorrar) para que la app no abra vacía ni abrume.
 * Primero para qué la quiere usar, y con eso se encienden solo las herramientas que necesita; luego cuánto
 * efectivo trae. Banco, tarjetas y sueldo se piden después, cuando ya anotó algunos gastos.
 * Cada paso se guarda al avanzar, se puede saltar, y todo se puede cambiar después.
 */
export function OnboardingScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const tools = useTools();
  const [step, setStep] = useState<Step | null>(null);
  const [purposes, setPurposes] = useState<Purpose[]>([]);

  useEffect(() => {
    savedPurposes(db).then(setPurposes);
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

  const wantsGoal = purposes.includes('saving');
  const total = wantsGoal ? 3 : 2;
  if (step === null) return null;
  if (step === 0) return <Welcome onStart={() => setStep(1)} onSkip={finish} />;
  if (step === 1)
    return (
      <PurposeStep
        onDone={async (chosen) => {
          await savePurposeStep(db, chosen);
          setPurposes(chosen);
          await tools.reload();
          setStep(2);
        }}
        onSkip={() => skipTo(2)}
      />
    );
  if (step === 2) return <CashStep total={total} onDone={() => setStep(wantsGoal ? 3 : 4)} onSkip={() => skipTo(wantsGoal ? 3 : 4)} />;
  if (step === 3) return <GoalStep onDone={() => skipTo(4)} onSkip={() => skipTo(4)} />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">¡Listo! 🎉</h1>
      <p className="text-xl">
        Para empezar, anota lo último que compraste. Así de fácil va a ser cada vez: toca <strong>Gasté</strong>, escribe cuánto y
        en qué.
      </p>
      <Link
        to="/gasto"
        replace
        onClick={() => void setOnboardingStep(db, 'done')}
        className="flex min-h-16 items-center justify-center rounded-2xl bg-emerald-800 px-5 text-center text-2xl font-bold text-white"
      >
        Anotar lo último que compré
      </Link>
      {purposes.includes('bills') && (
        <Link
          to="/recibos/nuevo"
          replace
          onClick={() => void setOnboardingStep(db, 'done')}
          className="flex min-h-16 items-center justify-center rounded-2xl border-2 border-stone-400 bg-surface px-5 text-center text-xl font-semibold"
        >
          Agregar mi primer recibo
        </Link>
      )}
      <button type="button" onClick={finish} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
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
      <p className="text-xl">Te ayuda a saber en qué se va tu dinero y a no olvidar tus pagos.</p>
      <p className="rounded-2xl bg-surface p-5 text-xl ring-1 ring-stone-200">
        🔒 Tus datos se quedan solo en este teléfono. Centavo no usa Internet ni te pide cuenta.
      </p>
      <p className="text-xl">Te hago 2 preguntas rápidas. Toma un minuto.</p>
      <button type="button" onClick={onStart} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        Empezar
      </button>
      <button type="button" onClick={onSkip} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
        Ahora no, ir al inicio
      </button>
    </div>
  );
}

/** Marco común de cada paso: "Paso n de total", título, explicación, el formulario y el botón de saltar. */
function StepFrame({
  n,
  total,
  title,
  intro,
  skipLabel = 'Saltar este paso',
  onSubmit,
  onSkip,
  children,
}: {
  n: number;
  total: number;
  title: string;
  intro: string;
  skipLabel?: string;
  onSubmit: (e: FormEvent) => void;
  onSkip: () => void;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <p className="text-lg font-semibold text-stone-700">Paso {n} de {total}</p>
      <h1 className="-mt-4 text-3xl font-bold">{title}</h1>
      <p className="text-xl">{intro}</p>
      {children}
      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        Siguiente
      </button>
      <button type="button" onClick={onSkip} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
        {skipLabel}
      </button>
    </form>
  );
}

/** Las opciones del paso 1, en palabras de la persona. */
const purposeOptions: { value: Purpose; label: string }[] = [
  { value: 'spending', label: 'Saber en qué se me va el dinero' },
  { value: 'bills', label: 'Que me recuerde pagar luz, agua, gas' },
  { value: 'saving', label: 'Ahorrar para algo' },
  { value: 'advanced', label: 'Llevar mis impuestos e inversiones' },
];

/** Paso 1: para qué quiere usar Centavo. Se pueden marcar varias; la primera viene marcada. */
function PurposeStep({ onDone, onSkip }: { onDone: (chosen: Purpose[]) => void; onSkip: () => void }) {
  const [chosen, setChosen] = useState<Purpose[]>(['spending']);
  const toggle = (p: Purpose) => setChosen((c) => (c.includes(p) ? c.filter((x) => x !== p) : [...c, p]));
  return (
    <StepFrame
      n={1}
      total={chosen.includes('saving') ? 3 : 2}
      title="¿Para qué quieres usar Centavo?"
      intro="Puedes elegir varias. Lo demás queda guardado para después, en Más."
      onSubmit={(e) => {
        e.preventDefault();
        onDone(chosen);
      }}
      onSkip={onSkip}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">¿Para qué quieres usar Centavo?</legend>
        {purposeOptions.map((o) => {
          const on = chosen.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => toggle(o.value)}
              className={`flex min-h-16 items-center gap-4 rounded-2xl border-2 px-4 py-3 text-left text-xl ${
                on ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-surface'
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 text-lg text-white ${
                  on ? 'border-emerald-800 bg-emerald-800' : 'border-stone-400 bg-surface'
                }`}
              >
                {on ? '✓' : ''}
              </span>
              {o.label}
            </button>
          );
        })}
      </fieldset>
    </StepFrame>
  );
}

/** Paso 2: cuánto efectivo trae hoy. Lo demás (banco, tarjeta, sueldo) se pide después. */
function CashStep({ total, onDone, onSkip }: { total: number; onDone: () => void; onSkip: () => void }) {
  const db = useDb();
  const [cashText, setCashText] = useState('');
  const [error, setError] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const cash = cashText.trim() === '' ? 0 : parseAmount(cashText);
    setError(cash === null);
    if (cash === null) return;
    await saveCashStep(db, cash);
    onDone();
  }

  return (
    <StepFrame
      n={2}
      total={total}
      title="¿Cuánto traes hoy?"
      intro="Para que Centavo sepa con cuánto empiezas. Una cantidad aproximada está bien."
      skipLabel="No sé, lo pongo después"
      onSubmit={save}
      onSkip={onSkip}
    >
      <MoneyInput
        label="¿Cuánto dinero en efectivo tienes hoy?"
        value={cashText}
        onChange={(v) => {
          setCashText(v);
          setError(false);
        }}
        hint="Lo que traes en la cartera y en casa"
        error={error && 'Escribe solo la cantidad, por ejemplo 1500'}
      />
    </StepFrame>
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
        className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl"
      />
    </div>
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
    <StepFrame n={3} total={3} title="Tu primera meta" intro="Ponerle nombre y fecha a lo que quieres ayuda a ahorrar. Centavo te dice cuánto apartar cada quincena." onSubmit={save} onSkip={onSkip}>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">¿Para qué quieres ahorrar?</legend>
        {errors.choice && <p className="font-semibold text-red-900">Elige una opción, o toca Saltar este paso</p>}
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
