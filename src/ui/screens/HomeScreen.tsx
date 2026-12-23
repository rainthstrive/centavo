import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { showMoney, useAmountsHidden } from '../privacy';
import { listBills } from '../../repos/bills';
import { backupDue } from '../../backup/backup';
import { budgetOverview } from '../../repos/budgets';
import { deleteTransaction, monthlyTotals } from '../../repos/transactions';
import { listRecurring, type AutoRun } from '../../repos/recurring';
import { syncBillReminders } from '../../bills/sync';
import { autoRunMessage, runRecurringNow } from '../recurringRun';
import { useToast } from '../Toast';
import { useDb } from '../DbContext';
import { useTools } from '../ToolsContext';

import { listAccounts, ownMoney } from '../../repos/accounts';
import { Link, useNavigate } from 'react-router';
import { dismissSetupHint, onboardingStep, shouldSuggestSetup } from '../../repos/onboarding';
import { currentMonth, today } from '../useMonth';
import { forecastMonth, MIN_MONTHS, rememberForecast, type MonthForecast } from '../../repos/forecast';
import { monthEndText } from '../forecastText';
import { todayAlerts, type TodayAlert } from '../todayText';
import { BigAmount } from '../BigAmount';
import { useCountUp } from '../countUp';
import { useReturn } from '../useReturn';

/**
 * Pantalla de Inicio (`#/`). Al abrir:
 * 1. Si la persona empieza de cero, la manda a la bienvenida.
 * 2. Anota los pagos e ingresos fijos que ya tocaron y avisa qué anotó, con Deshacer.
 * 3. Muestra una sola cifra grande (lo que tienes hoy), los dos botones de todos los días (Gasté y Me llegó dinero),
 *    «Para hoy» solo si hay algo que hacer, y un resumen corto del mes.
 * Lo demás (cuentas, metas, impuestos, respaldo…) vive en Más, para que Inicio no abrume.
 */
export function HomeScreen() {
  const db = useDb();
  const tools = useTools();
  const [haveNow, setHaveNow] = useState<number | null>(null);
  const [month, setMonth] = useState<{ income: number; expense: number } | null>(null);
  /** La previsión para la frase de fin de mes; solo cuando ya hay meses suficientes para que sea confiable. */
  const [forecast, setForecast] = useState<MonthForecast | null>(null);
  const hidden = useAmountsHidden();
  const [alerts, setAlerts] = useState<TodayAlert[]>([]);
  const toast = useToast();
  /** La cifra grande corre desde lo que tenías la última vez que viste Inicio. */
  const shownNow = useCountUp('home', haveNow);
  /** Evita que abrir la app y volver a ella al mismo tiempo anoten los fijos dos veces. */
  const refreshing = useRef(false);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  /** Carga todo lo de Inicio: dinero de hoy, el mes, la predicción (que se guarda para medir el acierto) y «Para hoy». */
  async function load() {
    const day = today();
    const [accounts, [totals], f, bills, budgets, backup, suggestSetup, recurring] = await Promise.all([
      listAccounts(db),
      monthlyTotals(db, currentMonth(), 1),
      forecastMonth(db, day),
      listBills(db, day),
      budgetOverview(db, currentMonth()),
      backupDue(db),
      shouldSuggestSetup(db),
      listRecurring(db),
    ]);
    setHaveNow(ownMoney(accounts));
    setMonth(totals ?? { income: 0, expense: 0 });
    void rememberForecast(db, f);
    // Con menos de 2 meses la predicción no cuenta el gasto diario y saldría engañosa («te quedan unos $0»).
    setForecast(f.monthsOfData >= MIN_MONTHS ? f : null);
    // Un pago que no alcanza sí se avisa siempre: sale de pagos y recibos ya conocidos, no de promedios.
    const outOfDates = recurring.filter((r) => r.active && r.nextDate === null);
    setAlerts(todayAlerts({ outOfDates, bills, budgets, shortfall: f.plan.shortfall, backup, suggestSetup }));
  }

  /** Quita los fijos que se acaban de anotar solos. Su siguiente fecha ya avanzó, así que no se vuelven a crear. */
  async function undoAutoRuns(runs: AutoRun[]) {
    for (const r of runs) await deleteTransaction(db, r.transactionId);
    toast({ message: 'Listo, los quitamos. En esas fechas ya no se vuelven a anotar.' });
    await load();
  }

  useEffect(() => {
    // Quien empieza de cero ve primero la bienvenida.
    onboardingStep(db).then((step) => {
      if (step === 'done') setReady(true);
      else navigate('/bienvenida', { replace: true });
    });
  }, [db, navigate]);

  /** Anota los fijos que ya tocaron y vuelve a calcular todo. */
  function refresh() {
    if (!ready || refreshing.current) return;
    refreshing.current = true;
    // Primero anota los pagos e ingresos fijos que ya tocaron, y luego calcula lo demás.
    runRecurringNow(db, today())
      .then((runs) => {
        if (runs.length) {
          toast({ message: autoRunMessage(runs), onUndo: () => undoAutoRuns(runs) });
          void syncBillReminders(db, today());
        }
      })
      .catch((err) => console.error(err))
      // Aunque falle lo de arriba, Inicio se calcula igual.
      .then(load)
      .catch((err) => console.error(err))
      .finally(() => {
        refreshing.current = false;
      });
  }

  useEffect(refresh, [db, ready]);
  // Si la app se quedó abierta de un día para otro, al volver ya es otro día (o otro mes).
  useReturn(refresh);

  if (!ready) return null;
  const monthEnd = forecast && monthEndText(forecast);
  const nothingThisMonth = month !== null && month.income === 0 && month.expense === 0;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('home.title')}</h1>

      <section aria-live="polite" className="rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-xl text-stone-700">{t('home.haveNow')}</p>
        {/* El lector de pantalla lee solo la cantidad final, no cada paso. */}
        <span className="sr-only">{haveNow === null ? '' : hidden ? t('privacy.hiddenAmount') : showMoney(haveNow)}</span>
        <div aria-hidden="true">
          <BigAmount maxRem={3} className="tracking-tight tabular-nums" text={shownNow === null ? '…' : showMoney(shownNow)} />
        </div>
        <p className="mt-1 text-lg text-stone-700">{t('home.haveNowHint')}</p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/gasto"
          className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-emerald-800 bg-emerald-800 px-2 py-3 text-center text-2xl font-bold text-white"
        >
          <span aria-hidden="true" className="text-3xl leading-none">−</span>
          {t('home.addExpense')}
        </Link>
        <Link
          to="/ingreso"
          className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-stone-400 bg-surface px-2 py-3 text-center text-xl font-bold text-stone-900"
        >
          <span aria-hidden="true" className="text-3xl leading-none">+</span>
          {t('home.addIncome')}
        </Link>
      </div>

      {alerts.length > 0 && (
        <section aria-labelledby="para-hoy" className="flex flex-col gap-3">
          <h2 id="para-hoy" className="text-2xl font-bold">{t('home.today')}</h2>
          {alerts.map((a) => (
            <div key={a.key} className="flex flex-col gap-1">
              <Link
                to={a.to}
                className={`flex min-h-16 items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 ${
                  a.dismissible ? 'border-stone-300 bg-surface' : 'border-amber-600 bg-amber-50'
                }`}
              >
                <span className="flex flex-col">
                  <span className="text-xl font-bold text-stone-900">{a.title}</span>
                  <span className="text-lg text-stone-800">{a.detail}</span>
                </span>
                <span className="shrink-0 rounded-xl bg-emerald-800 px-4 py-3 text-lg font-bold text-white">{a.action}</span>
              </Link>
              {a.dismissible && (
                <button
                  type="button"
                  onClick={async () => {
                    await dismissSetupHint(db);
                    setAlerts((list) => list.filter((x) => x.key !== a.key));
                    toast({ message: 'Listo, ya no te lo sugerimos. Puedes agregarlos cuando quieras en Más → Mis cuentas.' });
                  }}
                  className="min-h-12 self-end px-2 text-lg font-semibold text-stone-700 underline"
                >
                  No, gracias
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      <section aria-labelledby="este-mes" className="flex flex-col gap-3">
        <h2 id="este-mes" className="text-2xl font-bold">{t('home.thisMonth')}</h2>
        <div className="rounded-2xl bg-surface px-5 py-2 shadow-sm ring-1 ring-stone-200">
          {nothingThisMonth ? (
            <p className="py-3 text-lg text-stone-700">{t('home.nothingThisMonth')}</p>
          ) : (
            <dl className="text-xl">
              <div className="money-row border-b border-stone-200 py-3">
                <dt>{t('home.spent')}</dt>
                <dd className="font-bold">{month === null ? '…' : showMoney(month.expense)}</dd>
              </div>
              <div className="money-row border-b border-stone-200 py-3">
                <dt>{t('home.received')}</dt>
                <dd className="font-bold">{month === null ? '…' : showMoney(month.income)}</dd>
              </div>
            </dl>
          )}
          {monthEnd && tools.forecast && (
            <Link to="/prevision" className="flex flex-col border-b border-stone-200 py-3 text-lg">
              <span className={monthEnd.tone === 'warn' ? 'font-semibold text-amber-900' : 'text-stone-800'}>{monthEnd.text}</span>
              <span className="font-semibold text-emerald-900 underline">¿Por qué?</span>
            </Link>
          )}
          <Link to="/resumen" className="flex min-h-14 items-center text-xl font-bold text-emerald-900 underline">
            {t('home.summary')}
          </Link>
        </div>
      </section>
    </div>
  );
}
