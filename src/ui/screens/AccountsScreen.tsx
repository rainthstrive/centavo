import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { isSpendable, listAccounts, restoreAccount, type Account } from '../../repos/accounts';
import { investmentTotals, listInvestments, measuresGain, type Investment } from '../../repos/investments';
import { annualText, gainText, investmentKinds } from '../investmentText';
import { BigLink } from '../BigButton';
import { accountIcon, describeBalance } from '../accountText';
import { useDb } from '../DbContext';
import { useTools } from '../ToolsContext';

import { useToast } from '../Toast';
import { today } from '../useMonth';

/**
 * Pantalla "Mis cuentas" (`#/cuentas`, se abre desde Más): cuánto hay en cada lugar (efectivo, banco, tarjeta) y el
 * total; las inversiones van en su propia sección. «Lo que tengo y lo que debo» solo sale con Inversiones y Afore
 * encendida, y traer del banco (CSV) solo con Excel encendida.
 */
export function AccountsScreen() {
  const db = useDb();
  const tools = useTools();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as { archived?: string; saved?: string } | null;
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const toast = useToast();

  /** Lee las cuentas con su saldo de hoy. */
  async function load() {
    setAccounts(await listAccounts(db));
    setInvestments(await listInvestments(db, today()));
  }

  useEffect(() => {
    load();
  }, [db]);

  // Si venimos de guardar o quitar una cuenta, lo avisamos (y al quitarla, con Deshacer).
  useEffect(() => {
    if (state?.archived) toast({ message: t('accounts.archived'), onUndo: () => undoArchive(state.archived!) });
    else if (state?.saved) toast({ message: state.saved });
  }, [location.key]);

  /** Regresa la cuenta que se acaba de quitar. */
  async function undoArchive(id: string) {
    await restoreAccount(db, id);
    navigate('.', { replace: true, state: null });
    await load();
  }

  /** Tarjetas y préstamos son deuda, e inversiones son ahorro: se suman aparte de lo que tienes para gastar. */
  const isDebt = (a: Account) => a.type === 'credit' || a.type === 'loan';
  const have = (accounts ?? []).filter(isSpendable).reduce((sum, a) => sum + a.balance, 0);
  const owe = (accounts ?? []).filter(isDebt).reduce((sum, a) => sum - a.balance, 0);
  const totals = investmentTotals(investments);
  const totalGain = gainText(totals);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('accounts.title')}</h1>
      <p className="text-xl">{t('accounts.intro')}</p>
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-lg text-stone-700">{t('accounts.total')}</p>
        <p className={`text-4xl font-bold ${have < 0 ? 'text-red-900' : ''}`}>{accounts === null ? '…' : formatMoney(have)}</p>
        {owe > 0 && (
          <p className="mt-2 text-xl font-semibold text-red-900">
            {t('accounts.owe')} {formatMoney(owe)}
          </p>
        )}
      </section>
      <ul className="flex flex-col gap-3">
        {accounts?.filter((a) => a.type !== 'investment').map((a) => {
          const b = describeBalance(a);
          return (
            <li key={a.id}>
              <Link to={a.type === 'credit' ? `/tarjeta/${a.id}` : `/cuentas/${a.id}`} className="flex min-h-16 items-center gap-3 rounded-2xl border-2 border-stone-300 bg-white px-4 py-3">
                <span aria-hidden="true" className="text-3xl">{accountIcon[a.type]}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-xl font-semibold [overflow-wrap:anywhere]">{a.name}</span>
                  <span className={`text-lg ${b.className}`}>{b.text}</span>
                </span>
                <span className="text-lg font-bold text-emerald-900 underline">{a.type === 'credit' ? 'Ver' : t('accounts.edit')}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {investments.length > 0 && (
        <section aria-labelledby="inv-title" className="flex flex-col gap-3">
          <h2 id="inv-title" className="text-2xl font-bold">Tus inversiones</h2>
          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
            <p className="text-lg text-stone-700">Valen hoy</p>
            <p className="text-3xl font-bold">{formatMoney(totals.value)}</p>
            <p className={`text-lg ${totalGain.className}`}>{totalGain.text}</p>
          </div>
          <ul className="flex flex-col gap-3">
            {investments.map((i) => {
              const g = gainText(i);
              return (
                <li key={i.account.id}>
                  <Link to={`/inversion/${i.account.id}`} className="flex min-h-16 items-center gap-3 rounded-2xl border-2 border-stone-300 bg-white px-4 py-3">
                    <span aria-hidden="true" className="text-3xl">{investmentKinds[i.kind].icon}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-xl font-semibold [overflow-wrap:anywhere]">{i.account.name}</span>
                      <span className="text-lg text-stone-800">Vale {formatMoney(i.value)}</span>
                      {measuresGain(i.kind) && <span className={`text-lg ${g.className}`}>{g.text}</span>}
                      {i.annualBp !== null && <span className="text-lg text-stone-800">{annualText(i.annualBp)}</span>}
                    </span>
                    <span className="text-lg font-bold text-emerald-900 underline">Ver</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {accounts && accounts.length > 1 && <BigLink to="/mover" icon="🔁" label="Pasar dinero de una cuenta a otra" primary />}
      {tools.investments && <BigLink to="/patrimonio" icon="⚖️" label={t('wealth.title')} detail="Incluye inversiones y Afore" detailTone="info" />}
      <BigLink to="/cuentas/nueva" icon="➕" label={t('accounts.add')} />
      {tools.csv && <BigLink to="/csv" icon="📂" label="Traer movimientos del banco (CSV)" />}
    </div>
  );
}
