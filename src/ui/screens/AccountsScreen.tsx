import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { listAccounts, restoreAccount, type Account } from '../../repos/accounts';
import { BigLink } from '../BigButton';
import { accountIcon, describeBalance } from '../accountText';
import { useDb } from '../DbContext';
import { UndoToast } from '../UndoToast';

/** Cuánto hay en cada lugar (efectivo, banco, tarjeta) y el total. */
export function AccountsScreen() {
  const db = useDb();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as { archived?: string; saved?: string } | null;
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [message, setMessage] = useState(state?.archived ? t('accounts.archived') : state?.saved ?? '');

  /** Lee las cuentas con su saldo de hoy. */
  async function load() {
    setAccounts(await listAccounts(db));
  }

  useEffect(() => {
    load();
  }, [db]);

  /** Regresa la cuenta que se acaba de quitar. */
  async function undoArchive() {
    if (!state?.archived) return;
    await restoreAccount(db, state.archived);
    navigate('.', { replace: true, state: null });
    setMessage('');
    await load();
  }

  /** Tarjetas y préstamos son deuda: se suman aparte de lo que tienes. */
  const isDebt = (a: Account) => a.type === 'credit' || a.type === 'loan';
  const have = (accounts ?? []).filter((a) => !isDebt(a)).reduce((sum, a) => sum + a.balance, 0);
  const owe = (accounts ?? []).filter(isDebt).reduce((sum, a) => sum - a.balance, 0);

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
      <UndoToast message={message} onUndo={state?.archived && message ? undoArchive : undefined} />
      <ul className="flex flex-col gap-3">
        {accounts?.map((a) => {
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
      {accounts && accounts.length > 1 && <BigLink to="/mover" icon="🔁" label="Pasar dinero de una cuenta a otra" primary />}
      <BigLink to="/cuentas/nueva" icon="➕" label={t('accounts.add')} />
      <BigLink to="/csv" icon="📂" label="Traer movimientos del banco (CSV)" />
    </div>
  );
}
