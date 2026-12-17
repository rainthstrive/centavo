import { useEffect, useState } from 'react';
import { formatMoney } from '../../money/money';
import { forecastChecks, forecastMonth, rememberForecast, type ForecastCheck, type MonthForecast } from '../../repos/forecast';
import { listGoals, type GoalOverview } from '../../repos/goals';
import { longDate } from '../../bills/reminders';
import { useDb } from '../DbContext';
import { about, checkLine, goalPace, monthEndText, monthNetText, forecastReasons, itemLine, planText, rangeText } from '../forecastText';
import { today } from '../useMonth';

/**
 * Pantalla "¿Cómo voy a terminar el mes?" (`#/prevision`, herramienta de Más): con cuánto llegas a fin de mes,
 * de dónde sale el número y lo que falta por pasar.
 */
export function ForecastScreen() {
  const db = useDb();
  const [f, setF] = useState<MonthForecast | null>(null);
  const [goals, setGoals] = useState<GoalOverview[]>([]);
  const [checks, setChecks] = useState<ForecastCheck[]>([]);

  useEffect(() => {
    (async () => {
      const now = today();
      const forecast = await forecastMonth(db, now);
      await rememberForecast(db, forecast);
      setGoals(await listGoals(db, now));
      setChecks(await forecastChecks(db, now));
      setF(forecast);
    })().catch((err) => console.error(err));
  }, [db]);

  if (!f) return null;
  const head = monthEndText(f);
  const range = rangeText(f);
  const rows: [string, number][] = [
    ['Tienes hoy', f.haveNow],
    ['Te entra (ingresos fijos)', f.incoming],
    ['Pagos fijos y recibos', -f.fixedOut],
    ['Pago de tarjetas', -f.cardsOut],
    ['Gasto de todos los días (calculado)', -f.dailyOut],
  ];
  const cats = f.categories.filter((c) => c.typical > 0);
  const plan = planText(f);
  const onCard = f.items.filter((i) => !i.ownMoney);
  const paces = goals.map((g) => goalPace(g, f.monthNet, f.today)).filter((x): x is string => x !== null);
  // Solo los días en que pasa algo, más el último, para que la lista se lea de un vistazo.
  const keyDays = f.plan.days.filter((d, n) => d.items.length > 0 || n === f.plan.days.length - 1);
  const money = (c: number) => (c < 0 ? `−${formatMoney(-c)}` : formatMoney(c));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">🔮 ¿Cómo voy a terminar el mes?</h1>

      <section
        aria-live="polite"
        className={`flex flex-col gap-2 rounded-2xl p-5 ring-2 ${head.tone === 'warn' ? 'bg-amber-50 ring-amber-600' : 'bg-emerald-50 ring-emerald-700'}`}
      >
        <p className="text-lg">Al {longDate(f.endDate)}</p>
        <p className="text-4xl font-bold">{f.end < 0 ? `−${about(-f.end)}` : about(f.end)}</p>
        <p className="text-xl font-semibold">{head.text}.</p>
        {range && <p className="text-lg">{range}</p>}
      </section>

      <section
        className={`flex flex-col gap-3 rounded-2xl p-5 ring-2 ${plan.tone === 'warn' ? 'bg-amber-50 ring-amber-600' : 'bg-white ring-stone-300'}`}
      >
        <h2 className="text-2xl font-bold">Tu dinero día por día</h2>
        <p className={`text-lg ${plan.tone === 'warn' ? 'font-semibold text-amber-900' : ''}`}>
          {plan.tone === 'warn' ? '⚠️ ' : '✅ '}
          {plan.text}
        </p>
        <ol className="flex flex-col gap-2 text-lg">
          {keyDays.map((d) => {
            const isShort = f.plan.shortfall?.date === d.date;
            return (
              <li
                key={d.date}
                className={`flex flex-col rounded-xl p-3 ring-1 ${isShort ? 'bg-red-50 ring-red-700' : 'bg-white ring-stone-200'}`}
              >
                <span className="font-semibold">{longDate(d.date)}</span>
                {d.items.map((i) => (
                  <span key={i.name} className="flex justify-between gap-3">
                    <span>{i.name}</span>
                    <span className={`whitespace-nowrap ${i.amount > 0 ? 'text-emerald-800' : ''}`}>
                      {i.amount > 0 ? '+' : '−'}
                      {formatMoney(Math.abs(i.amount))}
                    </span>
                  </span>
                ))}
                <span className={`flex justify-between gap-3 ${d.balance < 0 ? 'font-bold text-red-900' : 'text-stone-700'}`}>
                  <span>Te quedaría</span>
                  <span className="whitespace-nowrap">{money(d.balance)}</span>
                </span>
              </li>
            );
          })}
        </ol>
        {f.dailyOut > 0 && <p className="text-base text-stone-700">Ya incluye unos {about(f.dailyOut / f.plan.days.length)} al día de gasto de todos los días.</p>}
      </section>

      <section className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <h2 className="text-2xl font-bold">La cuenta</h2>
        <dl className="flex flex-col gap-1 text-lg">
          {rows.filter(([, value], n) => n < 2 || value !== 0).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt>{label}</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums">{value < 0 ? `−${formatMoney(-value)}` : formatMoney(value)}</dd>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-4 border-t-2 border-stone-300 pt-2 text-xl font-bold">
            <dt>Te quedaría</dt>
            <dd className="whitespace-nowrap tabular-nums">{f.end < 0 ? `−${formatMoney(-f.end)}` : formatMoney(f.end)}</dd>
          </div>
        </dl>
      </section>

      <section className="flex flex-col gap-2 rounded-2xl bg-sky-50 p-5 ring-1 ring-sky-700">
        <h2 className="text-2xl font-bold">¿Por qué?</h2>
        <ul className="flex list-disc flex-col gap-2 pl-6 text-lg">
          {forecastReasons(f).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>

      {onCard.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-2xl font-bold">Se cargan a tu tarjeta</h2>
          <p className="text-lg text-stone-700">No mueven tu efectivo hasta que pagas la tarjeta.</p>
          <ul className="flex flex-col gap-2 text-lg">
            {onCard.map((i, n) => (
              <li key={`${i.date}-${i.name}-${n}`} className="flex justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-stone-200">
                <span>{itemLine(i).label}</span>
                <span className={`whitespace-nowrap font-semibold ${i.kind === 'income' ? 'text-emerald-800' : ''}`}>{itemLine(i).amount}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {cats.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-2xl font-bold">Por categoría</h2>
          <ul className="flex flex-col gap-2 text-lg">
            {cats.map((c) => (
              <li key={c.categoryId} className="flex flex-col rounded-xl bg-white p-3 ring-1 ring-stone-200">
                <span className="font-semibold">
                  <span aria-hidden="true">{c.icon} </span>
                  {c.name}
                </span>
                <span>
                  Sueles gastar {formatMoney(c.typical)}; este mes vas en {formatMoney(c.spent)}.
                </span>
                {c.spent > c.typical && <span className="font-bold text-amber-900">Ya vas arriba de lo normal.</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {goals.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
          <h2 className="text-2xl font-bold">🎯 Tus metas</h2>
          <p className="text-lg">{monthNetText(f.monthNet)}</p>
          {paces.map((p) => (
            <p key={p} className="text-lg font-semibold">
              {p}
            </p>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <h2 className="text-2xl font-bold">¿Qué tanto acierta?</h2>
        {checks.length ? (
          checks.map((c) => (
            <p key={c.month} className="text-lg">
              {checkLine(c)}
            </p>
          ))
        ) : (
          <p className="text-lg text-stone-700">Guardamos lo que calculamos al empezar cada mes. Al cerrarlo te diremos qué tanto acertamos.</p>
        )}
      </section>
    </div>
  );
}
