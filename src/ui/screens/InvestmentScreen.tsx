import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { formatMoney, parseAmount } from '../../money/money';
import {
  getInvestment,
  listValues,
  removeValue,
  restoreValue,
  setValue,
  type Investment,
  type InvestmentValue,
  measuresGain,
} from '../../repos/investments';
import { BigLink } from '../BigButton';
import { goalForInvestment } from '../../repos/goals';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { aforeVoluntaryText, annualText, contributedText, gainText, investmentKinds, liquidityText, valuedText } from '../investmentText';
import { MoneyInput } from '../MoneyInput';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';

/**
 * Pantalla de una inversión (`#/inversion/:id`): cuánto vale, cuánto has puesto y cuánto has ganado;
 * anotar lo que vale hoy (con Deshacer), meter o sacar dinero, y los valores anotados antes.
 */
export function InvestmentScreen() {
  const db = useDb();
  const { id = '' } = useParams();
  const [inv, setInv] = useState<Investment | null | undefined>(undefined);
  const [values, setValues] = useState<InvestmentValue[]>([]);
  const [goal, setGoal] = useState<{ id: string; name: string } | null>(null);
  const [valueText, setValueText] = useState('');
  const [valueError, setValueError] = useState<string | false>(false);
  const [message, setMessage] = useState('');
  /** Lo necesario para deshacer el último valor anotado: el nuevo y, si había, el que reemplazó. */
  const [last, setLast] = useState<{ id: string; replaced: InvestmentValue | null } | null>(null);

  /** Recarga la inversión y sus valores anotados. */
  async function load() {
    setInv((await getInvestment(db, id, today())) ?? null);
    setValues(await listValues(db, id));
    setGoal(await goalForInvestment(db, id));
  }

  useEffect(() => {
    load();
  }, [db, id]);

  /** Anota lo escrito como el valor de hoy. */
  async function save() {
    const value = parseAmount(valueText);
    if (value === null) {
      setValueError('Escribe cuánto vale, por ejemplo 10250');
      return;
    }
    setLast(await setValue(db, id, today(), value));
    setValueText('');
    setMessage(`Anotamos que hoy vale ${formatMoney(value)}`);
    await load();
  }

  /** Quita el valor recién anotado y regresa el que había ese día, si había. */
  async function undo() {
    if (!last) return;
    await removeValue(db, last.id);
    if (last.replaced) await restoreValue(db, last.replaced);
    setLast(null);
    setMessage('Listo, lo quitamos');
    await load();
  }

  if (inv === undefined) return null;
  if (inv === null) return <p className="text-xl">Esta inversión ya no está en tu lista.</p>;
  const kind = investmentKinds[inv.kind];
  const gain = gainText(inv);
  const annual = annualText(inv.annualBp);
  const isAfore = !measuresGain(inv.kind);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="flex items-center gap-3 text-3xl font-bold">
        <span aria-hidden="true">{kind.icon}</span>
        <span className="[overflow-wrap:anywhere]">{inv.account.name}</span>
      </h1>
      <p className="-mt-4 text-lg text-stone-700">{kind.label}</p>
      {goal && (
        <Link to={`/metas/${goal.id}`} className="-mt-2 text-lg font-semibold text-emerald-900 underline">
          🎯 Es para tu meta: {goal.name}
        </Link>
      )}

      <section className="flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-lg text-stone-700">{isAfore ? "Saldo de hoy" : "Vale hoy"}</p>
        <p className="text-4xl font-bold">{formatMoney(inv.value)}</p>
        {isAfore ? (
          <>
            <p className="mt-2 text-lg">{aforeVoluntaryText(inv.contributed)}</p>
            <p className="text-base text-stone-700">Lo demás lo ponen tu patrón y el gobierno, más lo que rinde.</p>
          </>
        ) : (
          <>
            <p className={`text-xl ${gain.className}`}>{gain.text}</p>
            {annual ? (
              <p className="text-lg font-semibold">{annual}</p>
            ) : (
              inv.valuedOn && <p className="text-base text-stone-700">Cuánto rinde al año lo verás cuando la tengas 3 meses o más.</p>
            )}
            <p className="mt-2 text-lg">{contributedText(inv.contributed)}</p>
          </>
        )}
        <p className="text-base text-stone-700">{valuedText(inv.valuedOn)}</p>
        <p className="mt-2 text-base text-stone-700">{liquidityText[inv.kind]}</p>
      </section>

      <section aria-label="Anotar cuánto vale hoy" className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <MoneyInput
          label={isAfore ? "¿Cuánto tienes hoy en tu Afore?" : "¿Cuánto vale hoy?"}
          value={valueText}
          onChange={(v) => {
            setValueText(v);
            setValueError(false);
          }}
          hint={isAfore ? "Viene en tu estado de cuenta de la Afore o en la app AforeMóvil. Con una vez al mes basta." : "Viene en tu estado de cuenta o en la app de tu inversión. Con una vez al mes basta."}
          error={valueError}
        />
        <button type="button" onClick={save} className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white">
          {isAfore ? 'Guardar mi saldo de hoy' : 'Guardar lo que vale hoy'}
        </button>
      </section>
      <UndoToast message={message} onUndo={last ? undo : undefined} />

      <div className="flex flex-col gap-3">
        <BigLink to={`/mover?a=${id}`} icon="➕" label="Meter más dinero" detail="Desde tu banco o efectivo" detailTone="info" />
        <BigLink to={`/mover?de=${id}`} icon="➖" label="Sacar dinero" detail="A tu banco o efectivo" detailTone="info" />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">Lo que ha valido</h2>
        {values.length === 0 && <p className="text-lg">Aún no anotas ningún valor.</p>}
        <ul className="flex flex-col gap-2">
          {values.map((v) => (
            <li key={v.id} className="flex items-baseline justify-between gap-3 rounded-2xl bg-white p-4 text-lg ring-1 ring-stone-200">
              <span>{fullDate(v.date)}</span>
              <span className="whitespace-nowrap font-bold">{formatMoney(v.value)}</span>
            </li>
          ))}
        </ul>
      </section>

      <Link to={`/cuentas/${id}`} className="text-center text-xl font-semibold text-emerald-900 underline">
        Cambiar nombre o tipo, o quitarla
      </Link>
    </div>
  );
}
