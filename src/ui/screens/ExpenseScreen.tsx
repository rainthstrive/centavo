import { useEffect, useId, useState, type FormEvent } from 'react';
import { t } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts, type Account } from '../../repos/accounts';
import { listCategories, type Category } from '../../repos/categories';
import { addExpense, deleteTransaction } from '../../repos/transactions';
import { budgetFor } from '../../repos/budgets';
import { budgetAlert } from '../budgetText';
import { useDb } from '../DbContext';
import { today } from '../useMonth';

/**
 * Registrar un gasto en tres pasos visibles en una sola pantalla:
 * cuánto, en qué y (si hay más de una) de qué cuenta. Siempre se puede deshacer.
 */
export function ExpenseScreen() {
  const db = useDb();
  const amountId = useId();
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ amount?: boolean; category?: boolean }>({});
  const [lastSaved, setLastSaved] = useState<{ id: string; amount: number } | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    listCategories(db, 'expense').then(setCategories);
    listAccounts(db).then((list) => {
      setAccounts(list);
      setAccountId((current) => current ?? list[0]?.id ?? null);
    });
  }, [db]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    const nextErrors = { amount: !amount, category: !categoryId };
    setErrors(nextErrors);
    if (!amount || !categoryId || !accountId) return;
    const date = today();
    const id = await addExpense(db, { accountId, categoryId, amount, date });
    const alert = budgetAlert(await budgetFor(db, categoryId, date.slice(0, 7)));
    setLastSaved({ id, amount });
    setMessage(`${t('expense.saved')}: ${formatMoney(amount)}.${alert ? ` ${alert}` : ''}`);
    setAmountText('');
    setCategoryId(null);
  }

  async function undo() {
    if (!lastSaved) return;
    await deleteTransaction(db, lastSaved.id);
    setLastSaved(null);
    setMessage(t('expense.undone'));
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('expense.title')}</h1>

      <div className="flex flex-col gap-2">
        <label htmlFor={amountId} className="text-xl font-semibold">{t('expense.amount')}</label>
        <div className="flex items-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-4 focus-within:border-emerald-800">
          <span aria-hidden="true" className="text-3xl text-stone-600">$</span>
          <input
            id={amountId}
            inputMode="decimal"
            autoComplete="off"
            value={amountText}
            onChange={(e) => {
              setAmountText(e.target.value);
              setErrors((er) => ({ ...er, amount: false }));
            }}
            aria-describedby={`${amountId}-hint`}
            aria-invalid={errors.amount || undefined}
            className="min-h-16 w-full bg-transparent text-4xl font-bold outline-none"
          />
        </div>
        <p id={`${amountId}-hint`} className={errors.amount ? 'font-semibold text-red-800' : 'text-stone-600'}>
          {errors.amount ? t('expense.amountError') : t('expense.amountHint')}
        </p>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t('expense.category')}</legend>
        {errors.category && <p className="font-semibold text-red-800">{t('expense.categoryError')}</p>}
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
          {t('expense.account')}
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

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        {t('expense.save')}
      </button>

      <div aria-live="polite" className="min-h-16">
        {message && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-stone-900 px-5 py-3 text-lg text-white">
            <span>{message}</span>
            {lastSaved && (
              <button type="button" onClick={undo} className="min-h-12 rounded-xl border-2 border-white px-4 font-bold">
                {t('expense.undo')}
              </button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
