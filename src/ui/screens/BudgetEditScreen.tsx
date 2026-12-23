import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { t } from '../../i18n';
import { parseAmount } from '../../money/money';
import { showMoney } from '../privacy';
import { budgetFor, removeBudget, setBudget, type BudgetLine } from '../../repos/budgets';
import { useDb } from '../DbContext';
import { currentMonth } from '../useMonth';
import { fitFontSize } from '../fitText';
import { useHiddenInput } from '../useHiddenInput';

/**
 * Pantalla para poner o quitar el límite mensual de una categoría (`#/presupuesto/:categoryId`).
 * El cambio vale desde este mes. Al terminar regresa a Mis gastos (`#/resumen`), que lo confirma con un aviso
 * breve y Deshacer.
 */
export function BudgetEditScreen() {
  const db = useDb();
  const { categoryId = '' } = useParams();
  const navigate = useNavigate();
  const inputId = useId();
  const month = currentMonth();
  const [line, setLine] = useState<BudgetLine | null | undefined>(undefined);
  const [text, setText] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    budgetFor(db, categoryId, month).then((l) => {
      setLine(l ?? null);
      if (l?.limit) setText((l.limit / 100).toFixed(2));
    });
  }, [db, categoryId, month]);

  const field = useHiddenInput(text, (v) => {
    setText(v);
    setError(false);
  });

  /** Regresa a Mis gastos pasando el límite anterior, para que el Deshacer del aviso lo pueda restaurar. */
  function back(message: string) {
    navigate('/resumen', { state: { budgetChange: { message, categoryId, previous: line?.limit ?? null } } });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(text);
    setError(!amount);
    if (!amount) return;
    await setBudget(db, categoryId, month, amount);
    back(`${t('budget.saved')}: ${showMoney(amount)} al mes en ${line?.name ?? ''}`);
  }

  async function remove() {
    await removeBudget(db, categoryId, month);
    back(`${t('budget.removed')} de ${line?.name ?? ''}`);
  }

  if (line === undefined) return null;
  if (line === null) return <p className="text-xl">No encontramos esa categoría.</p>;

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="flex items-center gap-3 text-3xl font-bold">
        <span aria-hidden="true">{line.icon}</span>
        {line.name}
      </h1>
      <p className="text-xl">Este mes llevas <strong>{showMoney(line.spent)}</strong>.</p>
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-xl font-semibold">
          {t('budget.question')} {line.name.toLowerCase()}?
        </label>
        <div className="@container flex items-center gap-2 rounded-2xl border-2 border-stone-400 bg-surface px-4 focus-within:border-emerald-800">
          <span aria-hidden="true" className="shrink-0 text-3xl text-stone-600">$</span>
          <input
            id={inputId}
            inputMode="decimal"
            autoComplete="off"
            {...field}
            aria-describedby={`${inputId}-hint`}
            aria-invalid={error || undefined}
            className="min-h-16 w-full min-w-0 bg-transparent font-bold outline-none"
            style={{ fontSize: fitFontSize(field.value || '0', 2.25, 1.25, '2.5rem') }}
          />
        </div>
        <p id={`${inputId}-hint`} className={error ? 'font-semibold text-red-900' : 'text-stone-600'}>
          {error ? t('expense.amountError') : t('budget.hint')}
        </p>
      </div>
      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        {t('budget.save')}
      </button>
      {line.limit !== null && (
        <button
          type="button"
          onClick={remove}
          className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold"
        >
          {t('budget.remove')}
        </button>
      )}
    </form>
  );
}
