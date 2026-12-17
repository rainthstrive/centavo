import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { longDate } from '../../bills/reminders';
import { formatMoney } from '../../money/money';
import { listRecurring, type Recurring } from '../../repos/recurring';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { frequencyText } from '../recurringText';
import { useToast } from '../Toast';

/**
 * Pantalla "Pagos e ingresos fijos" (`#/fijos`, se abre desde Más): lo que se repite igual (sueldo, renta,
 * suscripciones). Centavo los anota solo al abrir Inicio.
 */
export function RecurringScreen() {
  const db = useDb();
  const location = useLocation();
  const saved = (location.state as { saved?: string } | null)?.saved;
  const toast = useToast();
  const [items, setItems] = useState<Recurring[] | null>(null);

  useEffect(() => {
    listRecurring(db).then(setItems);
  }, [db]);

  // Si venimos de guardar uno, lo avisamos.
  useEffect(() => {
    if (saved) toast({ message: saved });
  }, [location.key]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Pagos e ingresos fijos</h1>
      <p className="text-xl">
        Lo que entra o sale igual cada mes, como tu sueldo, la renta o una suscripción. Centavo lo anota solo el día que toca, y
        siempre puedes deshacerlo.
      </p>
      {items && items.length === 0 && <p className="text-xl text-stone-700">Todavía no tienes ninguno.</p>}
      <ul className="flex flex-col gap-3">
        {items?.map((r) => (
          <li key={r.id}>
            <Link
              to={`/fijos/${r.id}`}
              className={`flex min-h-16 items-center gap-3 rounded-2xl border-2 px-4 py-3 ${r.active ? 'border-stone-300 bg-white' : 'border-dashed border-stone-400 bg-stone-100'}`}
            >
              <span aria-hidden="true" className="text-3xl">{r.icon ?? (r.kind === 'income' ? '💰' : '🧾')}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-xl font-semibold [overflow-wrap:anywhere]">{r.name}</span>
                <span className={`text-xl font-bold ${r.kind === 'income' ? 'text-emerald-900' : ''}`}>
                  {r.kind === 'income' ? 'Entra' : 'Sale'} {formatMoney(r.amount)}
                </span>
                <span className="text-lg text-stone-700">{frequencyText(r.frequency, r.day)}</span>
                <span className="text-lg text-stone-700">
                  {r.active ? `Siguiente: ${longDate(r.nextDate)}` : 'En pausa: no se anota'}
                </span>
              </span>
              <span className="text-lg font-bold text-emerald-900 underline">Cambiar</span>
            </Link>
          </li>
        ))}
      </ul>
      <BigLink to="/fijos/nuevo" icon="➕" label="Agregar un pago o ingreso fijo" primary />
    </div>
  );
}
