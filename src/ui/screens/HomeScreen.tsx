import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { listBills } from '../../repos/bills';
import { backupDue } from '../../backup/backup';
import { taxHomeDetail } from '../taxText';
import { budgetOverview } from '../../repos/budgets';
import { listGoals } from '../../repos/goals';
import { deleteTransaction, spendByCategory } from '../../repos/transactions';
import type { AutoRun } from '../../repos/recurring';
import { syncBillReminders } from '../../bills/sync';
import { autoRunMessage, runRecurringNow } from '../recurringRun';
import { UndoToast } from '../UndoToast';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { listAccounts, ownMoney } from '../../repos/accounts';
import { Link, useNavigate } from 'react-router';
import { onboardingStep } from '../../repos/onboarding';
import { currentMonth, today } from '../useMonth';
import { forecastMonth, rememberForecast } from '../../repos/forecast';
import { forecastHeadline } from '../forecastText';

/**
 * Pantalla de Inicio (`#/`). Al abrir:
 * 1. Si la persona empieza de cero, la manda a la bienvenida.
 * 2. Anota los pagos e ingresos fijos que ya tocaron y avisa qué anotó, con Deshacer.
 * 3. Muestra lo gastado en el mes, el dinero de hoy, la predicción de fin de mes y avisos en cada botón.
 */
export function HomeScreen() {
  const db = useDb();
  const [spent, setSpent] = useState<number | null>(null);
  const [haveNow, setHaveNow] = useState<number | null>(null);
  const [forecast, setForecast] = useState<{ text: string; tone: 'good' | 'warn' } | null>(null);
  const [billsDetail, setBillsDetail] = useState<string | undefined>();
  const [budgetDetail, setBudgetDetail] = useState<string | undefined>();
  const [goalDetail, setGoalDetail] = useState<string | undefined>();
  const [taxDetail, setTaxDetail] = useState<string | undefined>();
  const [backupDetail, setBackupDetail] = useState<string | undefined>();
  const [autoRuns, setAutoRuns] = useState<AutoRun[]>([]);
  const [autoMessage, setAutoMessage] = useState('');
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  /**
   * Lo de la tarjeta de arriba: gastado en el mes, dinero de hoy y predicción (que se guarda para medir el acierto).
   */
  async function loadSpent() {
    const rows = await spendByCategory(db, currentMonth());
    setSpent(rows.reduce((sum, r) => sum + r.spent, 0));
    setHaveNow(ownMoney(await listAccounts(db)));
    const f = await forecastMonth(db, today());
    void rememberForecast(db, f);
    setForecast(forecastHeadline(f));
  }

  /** Quita los fijos que se acaban de anotar solos. Su siguiente fecha ya avanzó, así que no se vuelven a crear. */
  async function undoAutoRuns() {
    for (const r of autoRuns) await deleteTransaction(db, r.transactionId);
    setAutoRuns([]);
    setAutoMessage('Listo, los quitamos. En esas fechas ya no se vuelven a anotar.');
    await loadSpent();
    refresh();
  }

  useEffect(() => {
    // Quien empieza de cero ve primero la bienvenida.
    onboardingStep(db).then((step) => {
      if (step === 'done') setReady(true);
      else navigate('/bienvenida', { replace: true });
    });
  }, [db, navigate]);

  useEffect(() => {
    if (!ready) return;
    // Primero anota los pagos e ingresos fijos que ya tocaron, y luego calcula lo demás.
    runRecurringNow(db, today())
      .then((runs) => {
        if (runs.length) {
          setAutoRuns(runs);
          setAutoMessage(autoRunMessage(runs));
          void syncBillReminders(db, today());
        }
      })
      .catch((err) => console.error(err))
      .finally(() => {
        void loadSpent();
        refresh();
      });
  }, [db, ready]);

  /** Las líneas de aviso de cada botón: recibos por vencer, límites, impuestos, respaldo y avance de la meta. */
  function refresh() {
    listBills(db, today()).then((bills) => {
      const overdue = bills.filter((b) => b.status === 'overdue').length;
      const soon = bills.filter((b) => b.status === 'today' || b.status === 'soon').length;
      const parts = [];
      if (overdue) parts.push(`${overdue} ${overdue === 1 ? 'vencido' : 'vencidos'}`);
      if (soon) parts.push(`${soon} por vencer`);
      setBillsDetail(parts.length ? parts.join(', ') : undefined);
    });
    budgetOverview(db, currentMonth()).then((lines) => {
      const over = lines.filter((l) => l.level === 'over').length;
      const near = lines.filter((l) => l.level === 'warning').length;
      const parts = [];
      if (over) parts.push(`${over} ${over === 1 ? 'límite rebasado' : 'límites rebasados'}`);
      if (near) parts.push(`${near} cerca del límite`);
      setBudgetDetail(parts.length ? parts.join(', ') : undefined);
    });
    taxHomeDetail(db, today()).then(setTaxDetail);
    backupDue(db).then(({ due, days }) => {
      if (due) setBackupDetail(days === null ? 'Todavía no haces un respaldo' : `Tu último respaldo fue hace ${days} días`);
    });
    listGoals(db, today()).then((goals) => {
      const first = goals[0];
      setGoalDetail(first ? `${first.name}: ${Math.round(first.plan.ratio * 100)} %` : undefined);
    });
  }

  if (!ready) return null;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('home.title')}</h1>
      <section aria-live="polite" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-lg text-stone-700">{t('home.spentThisMonth')}</p>
        <p className="text-4xl font-bold">{spent === null ? '…' : formatMoney(spent)}</p>
        {haveNow !== null && (
          <p className="mt-2 text-lg text-stone-700">
            Tienes hoy en efectivo y bancos: <strong className="text-stone-900">{formatMoney(haveNow)}</strong>
          </p>
        )}
        {forecast && (
          <Link
            to="/prevision"
            className={`mt-3 flex min-h-16 flex-col justify-center rounded-xl px-4 py-3 text-lg font-semibold ring-2 ${
              forecast.tone === 'warn' ? 'bg-amber-50 text-amber-900 ring-amber-600' : 'bg-emerald-50 text-emerald-900 ring-emerald-700'
            }`}
          >
            <span>🔮 {forecast.text}</span>
            <span className="font-normal text-stone-700 underline">¿Por qué?</span>
          </Link>
        )}
      </section>
      <UndoToast message={autoMessage} onUndo={autoRuns.length ? undoAutoRuns : undefined} />
      <div className="flex flex-col gap-4">
        <BigLink to="/gasto" icon="➕" label={t('home.addExpense')} primary />
        <BigLink to="/ingreso" icon="💰" label={t('home.addIncome')} />
        <BigLink to="/recibos" icon="🧾" label={t('home.bills')} detail={billsDetail} />
        <BigLink to="/metas" icon="🎯" label={t('home.goals')} detail={goalDetail} detailTone="info" />
        <BigLink to="/resumen" icon="📊" label={t('home.summary')} detail={budgetDetail} />
        <BigLink to="/movimientos" icon="🗒️" label={t('home.movements')} />
        <BigLink to="/impuestos" icon="🧮" label="Mis impuestos" detail={taxDetail} detailTone="info" />
        <BigLink to="/cuentas" icon="🏦" label={t('home.accounts')} />
        <BigLink to="/patrimonio" icon="⚖️" label="Todo lo que tienes" detail="Lo que tienes menos lo que debes" detailTone="info" />
        <BigLink to="/fijos" icon="🔄" label="Pagos e ingresos fijos" />
        <BigLink to="/respaldo" icon="🛟" label={t('home.backup')} detail={backupDetail} />
      </div>
    </div>
  );
}
