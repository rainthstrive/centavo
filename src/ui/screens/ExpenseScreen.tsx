import { useEffect, useState, type FormEvent } from 'react';
import { t, type MessageKey } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts, type Account } from '../../repos/accounts';
import { listCategories, type Category } from '../../repos/categories';
import { addExpense, addIncome, deleteTransaction } from '../../repos/transactions';
import { budgetFor } from '../../repos/budgets';
import { MSI_OPTIONS, setMsi } from '../../repos/cards';
import { Choice } from '../Choice';
import { budgetAlert } from '../budgetText';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
import { syncBillReminders } from '../../bills/sync';

type Kind = 'expense' | 'income';

const text: Record<Kind, Record<'title' | 'amount' | 'category' | 'categoryError' | 'account' | 'save' | 'saved', MessageKey>> = {
  expense: {
    title: 'expense.title',
    amount: 'expense.amount',
    category: 'expense.category',
    categoryError: 'expense.categoryError',
    account: 'expense.account',
    save: 'expense.save',
    saved: 'expense.saved',
  },
  income: {
    title: 'income.title',
    amount: 'income.amount',
    category: 'income.category',
    categoryError: 'income.categoryError',
    account: 'income.account',
    save: 'income.save',
    saved: 'income.saved',
  },
};

export const ExpenseScreen = () => <MovementScreen kind="expense" />;
export const IncomeScreen = () => <MovementScreen kind="income" />;

/**
 * Registrar un gasto o un ingreso en una sola pantalla: cuánto, en qué
 * y (si hay más de una) en qué cuenta. Siempre se puede deshacer.
 */
function MovementScreen({ kind }: { kind: Kind }) {
  const db = useDb();
  const k = text[kind];
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ amount?: boolean; category?: boolean }>({});
  const [msiMonths, setMsiMonths] = useState<number | null>(null);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    listCategories(db, kind).then(setCategories);
    listAccounts(db).then((list) => {
      setAccounts(list);
      setAccountId((current) => current ?? list[0]?.id ?? null);
    });
  }, [db, kind]);

  const isCredit = accounts.find((a) => a.id === accountId)?.type === 'credit';

  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    setErrors({ amount: !amount, category: !categoryId });
    if (!amount || !categoryId || !accountId) return;
    const date = today();
    const movement = { accountId, categoryId, amount, date };
    const id = kind === 'expense' ? await addExpense(db, movement) : await addIncome(db, movement);
    const months = kind === 'expense' && isCredit ? msiMonths : null;
    if (months) await setMsi(db, id, months);
    const alert = kind === 'expense' ? budgetAlert(await budgetFor(db, categoryId, date.slice(0, 7))) : null;
    setLastSaved(id);
    setMessage(`${t(k.saved)}: ${formatMoney(amount)}${months ? ` a ${months} meses sin intereses` : ''}.${alert ? ` ${alert}` : ''}`);
    setAmountText('');
    setCategoryId(null);
    setMsiMonths(null);
    if (isCredit) void syncBillReminders(db, date);
  }

  async function undo() {
    if (!lastSaved) return;
    await deleteTransaction(db, lastSaved);
    setLastSaved(null);
    setMessage(t('expense.undone'));
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t(k.title)}</h1>

      <MoneyInput
        label={t(k.amount)}
        value={amountText}
        onChange={(v) => {
          setAmountText(v);
          setErrors((er) => ({ ...er, amount: false }));
        }}
        hint={t('expense.amountHint')}
        error={errors.amount && t('expense.amountError')}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t(k.category)}</legend>
        {errors.category && <p className="font-semibold text-red-800">{t(k.categoryError)}</p>}
        <div className="grid grid-cols-2 gap-3">
          {categories.map((c) => {
            const selected = c.id === categoryId;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setCategoryId(c.id);
                  setErrors((er) => ({ ...er, category: false }));
                }}
                className={`flex min-h-16 min-w-0 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-lg ${
                  selected ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-white'
                }`}
              >
                <span aria-hidden="true" className="text-2xl">{c.icon}</span>
                <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{c.name}</span>
                {selected && <span className="sr-only"> (elegida)</span>}
              </button>
            );
          })}
        </div>
      </fieldset>

      {accounts.length > 1 && (
        <label className="flex flex-col gap-2 text-xl font-semibold">
          {t(k.account)}
          <select
            value={accountId ?? ''}
            onChange={(e) => setAccountId(e.target.value)}
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </label>
      )}

      {kind === 'expense' && isCredit && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-xl font-semibold">¿Fue a meses sin intereses?</legend>
          <div className="grid grid-cols-3 gap-3">
            <Choice selected={msiMonths === null} onClick={() => setMsiMonths(null)}>No</Choice>
            {MSI_OPTIONS.map((m) => (
              <Choice key={m} selected={msiMonths === m} onClick={() => setMsiMonths(m)}>{m} meses</Choice>
            ))}
          </div>
        </fieldset>
      )}

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        {t(k.save)}
      </button>

      <UndoToast message={message} onUndo={lastSaved ? undo : undefined} />
    </form>
  );
}
