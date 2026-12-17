import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { t, type MessageKey } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts, type Account } from '../../repos/accounts';
import { listCategories, type Category } from '../../repos/categories';
import { addExpense, addIncome, addSplitExpense, deleteSplit, deleteTransaction } from '../../repos/transactions';
import { checkSplit, type SplitRow } from '../split';
import { budgetFor } from '../../repos/budgets';
import { MSI_OPTIONS, setMsi } from '../../repos/cards';
import { Choice } from '../Choice';
import { budgetAlert } from '../budgetText';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { useFixedBarHeight, useToast } from '../Toast';
import { today } from '../useMonth';
import { syncBillReminders } from '../../bills/sync';
import { lastCategoryFor, recentPayees, recentTags } from '../../repos/labels';

/** La misma pantalla sirve para gastos e ingresos; solo cambian los textos y el signo. */
type Kind = 'expense' | 'income';

/** Qué texto de `es-MX.ts` usa cada parte de la pantalla según sea gasto o ingreso. */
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

/** Desplazamiento suave, salvo que la persona pidió menos movimiento en su teléfono. */
const smoothScroll = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

/** Pantalla "Gasté" (`#/gasto`). */
export const ExpenseScreen = () => <MovementScreen kind="expense" />;
/** Pantalla "Me llegó dinero" (`#/ingreso`). */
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
  /** Partes de otras categorías cuando se divide el gasto (vacío = no se divide). */
  const [splitRows, setSplitRows] = useState<SplitRow[]>([]);
  const [splitTried, setSplitTried] = useState(false);
  const [payee, setPayee] = useState('');
  const [payees, setPayees] = useState<string[]>([]);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [showTag, setShowTag] = useState(false);
  /** Lugar, dividir y etiqueta van cerrados: casi nunca se usan y alargaban la pantalla. */
  const [showMore, setShowMore] = useState(false);
  /** La cuenta se muestra en una línea («Pagaste con: Efectivo») y se abre la lista solo para cambiarla. */
  const [pickAccount, setPickAccount] = useState(false);
  const [tag, setTag] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const ids = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLFieldSetElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useFixedBarHeight(barRef);
  const toast = useToast();

  /** Comercios y etiquetas recientes, para elegirlos con un toque. */
  function loadLabels() {
    recentPayees(db, kind).then(setPayees);
    recentTags(db).then(setTags);
  }

  // Si ya compraste ahí antes, elegimos la misma categoría, salvo que ya hayas elegido otra tú.
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    const name = payee.trim();
    if (!name || picked) return;
    const timer = setTimeout(() => {
      lastCategoryFor(db, name, kind).then((id) => {
        setSuggested(id);
        if (id) {
          setCategoryId(id);
          setErrors((er) => ({ ...er, category: false }));
        }
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [db, kind, payee, picked]);

  useEffect(() => {
    loadLabels();
    listCategories(db, kind).then(setCategories);
    listAccounts(db).then((list) => {
      setAccounts(list);
      setAccountId((current) => current ?? list[0]?.id ?? null);
    });
  }, [db, kind]);

  /** Con tarjeta de crédito se ofrece pagar a meses sin intereses. */
  const isCredit = accounts.find((a) => a.id === accountId)?.type === 'credit';

  /**
   * Valida, guarda y deja la pantalla lista para el siguiente. Lo confirma con un aviso breve (`useToast`) con
   * Deshacer, que también dice si el gasto acerca o rebasa el límite de su categoría.
   */
  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    setErrors({ amount: !amount, category: !categoryId });
    // El botón de guardar siempre está a la vista; si falta algo, llevamos a la persona justo ahí.
    if (!amount) {
      amountRef.current?.focus();
      return;
    }
    if (!categoryId) {
      categoryRef.current?.scrollIntoView({ behavior: smoothScroll(), block: 'start' });
      return;
    }
    if (!accountId) return;
    const date = today();
    const month = date.slice(0, 7);
    if (splitRows.length > 0) {
      // Gasto dividido: a la categoría elegida arriba le queda lo que no se repartió en las partes.
      setSplitTried(true);
      const split = checkSplit(amount, categoryId, splitRows);
      if (!split.parts) return;
      const splitId = await addSplitExpense(db, { accountId, date, payee, tag, parts: split.parts });
      const name = (id: string) => categories.find((c) => c.id === id)?.name ?? '';
      const alerts = [];
      for (const p of split.parts) {
        const a = budgetAlert(await budgetFor(db, p.categoryId, month));
        if (a) alerts.push(a);
      }
      toast({
        message: `${t(k.saved)}: ${formatMoney(amount)}, dividido en ${split.parts.map((p) => `${name(p.categoryId)} ${formatMoney(p.amount)}`).join(', ')}.${alerts.length ? ` ${alerts.join(' ')}` : ''}`,
        onUndo: () => undo({ split: true, id: splitId }),
      });
    } else {
      const movement = { accountId, categoryId, amount, date, payee, tag };
      const id = kind === 'expense' ? await addExpense(db, movement) : await addIncome(db, movement);
      const months = kind === 'expense' && isCredit ? msiMonths : null;
      if (months) await setMsi(db, id, months);
      const alert = kind === 'expense' ? budgetAlert(await budgetFor(db, categoryId, month)) : null;
      toast({
        message: `${t(k.saved)}: ${formatMoney(amount)}${months ? ` a ${months} meses sin intereses` : ''}.${alert ? ` ${alert}` : ''}`,
        onUndo: () => undo({ split: false, id }),
      });
    }
    setSplitRows([]);
    setSplitTried(false);
    setAmountText('');
    setCategoryId(null);
    setSuggested(null);
    setPicked(false);
    setPayee('');
    setTag('');
    setShowTag(false);
    setShowMore(false);
    setPickAccount(false);
    setMsiMonths(null);
    loadLabels();
    // Listo para el siguiente: de vuelta arriba con el cursor en la cantidad.
    window.scrollTo({ top: 0, behavior: smoothScroll() });
    amountRef.current?.focus({ preventScroll: true });
    // El saldo cambió: el aviso de "no te alcanza" puede aparecer o quitarse.
    void syncBillReminders(db, today());
  }

  /** Borra lo que se acaba de guardar: un movimiento o un gasto dividido completo. */
  async function undo(saved: { split: boolean; id: string }) {
    if (saved.split) await deleteSplit(db, saved.id);
    else await deleteTransaction(db, saved.id);
    toast({ message: t('expense.undone') });
  }

  // Revisión en vivo de las partes, para decir cuánto le queda a la categoría principal.
  const total = parseAmount(amountText);
  const split = checkSplit(total, categoryId, splitRows);
  const mainName = categories.find((c) => c.id === categoryId)?.name;

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t(k.title)}</h1>

      <MoneyInput
        label={t(k.amount)}
        value={amountText}
        inputRef={amountRef}
        autoFocus
        onChange={(v) => {
          setAmountText(v);
          setErrors((er) => ({ ...er, amount: false }));
        }}
        hint={t('expense.amountHint')}
        error={errors.amount && t('expense.amountError')}
      />

      <fieldset ref={categoryRef} className="flex scroll-mt-6 flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t(k.category)}</legend>
        {suggested && suggested === categoryId && payee.trim() && (
          <p className="text-lg text-emerald-900">
            Elegimos «{categories.find((c) => c.id === categoryId)?.name}», como la última vez en {payee.trim()}. Puedes cambiarla.
          </p>
        )}
        {errors.category && <p className="font-semibold text-red-800">{t(k.categoryError)}</p>}
        <div className="grid grid-cols-3 gap-2">
          {categories.map((c) => {
            const selected = c.id === categoryId;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setCategoryId(c.id);
                  setPicked(true);
                  setErrors((er) => ({ ...er, category: false }));
                }}
                className={`flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1 py-2 text-center text-base leading-tight ${
                  selected ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-white'
                }`}
              >
                <span aria-hidden="true" className="text-3xl">{c.icon}</span>
                <span className="min-w-0 max-w-full hyphens-auto [overflow-wrap:anywhere]">{c.name}</span>
                {selected && <span className="sr-only"> (elegida)</span>}
              </button>
            );
          })}
        </div>
      </fieldset>

      {accounts.length > 1 &&
        (pickAccount ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xl font-semibold">{t(k.account)}</legend>
            {accounts.map((a) => (
              <Choice
                key={a.id}
                selected={a.id === accountId}
                onClick={() => {
                  setAccountId(a.id);
                  setPickAccount(false);
                }}
              >
                {a.name}
              </Choice>
            ))}
          </fieldset>
        ) : (
          <p className="flex flex-wrap items-center gap-x-3 text-xl">
            <span>
              {kind === 'expense' ? 'Pagaste con:' : 'Llegó a:'} <strong>{accounts.find((a) => a.id === accountId)?.name}</strong>
            </span>
            <button type="button" onClick={() => setPickAccount(true)} className="min-h-12 font-bold text-emerald-900 underline">
              Cambiar
            </button>
          </p>
        ))}

      {kind === 'expense' && isCredit && splitRows.length === 0 && (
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

      {!showMore ? (
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setShowMore(true)}
          className="min-h-16 rounded-2xl border-2 border-dashed border-stone-400 bg-white px-5 text-xl font-semibold"
        >
          {kind === 'expense' ? 'Más opciones: dónde fue, dividir, etiqueta' : 'Más opciones: de dónde vino, etiqueta'}
        </button>
      ) : (
        <>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-payee`} className="text-xl font-semibold">
            {kind === 'expense' ? '¿Dónde fue?' : '¿De dónde viene?'} <span className="font-normal text-stone-600">(si quieres)</span>
          </label>
          <input
            id={`${ids}-payee`}
            value={payee}
            onChange={(e) => setPayee(e.target.value)}
            autoComplete="off"
            aria-describedby={`${ids}-payee-hint`}
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl"
          />
          <p id={`${ids}-payee-hint`} className="text-stone-600">
            {kind === 'expense' ? 'Por ejemplo: OXXO, farmacia, el mercado' : 'Por ejemplo: tu trabajo, una venta'}
          </p>
          {payees.length > 0 && (
            <div role="group" aria-label="Usados hace poco" className="flex flex-wrap gap-2">
              {payees.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={payee.trim().toLowerCase() === p.toLowerCase()}
                  onClick={() => setPayee(p)}
                  className={`min-h-12 rounded-full border-2 px-4 text-lg ${
                    payee.trim().toLowerCase() === p.toLowerCase() ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>

        {kind === 'expense' &&
          (splitRows.length === 0 ? (
            <button
              type="button"
              onClick={() => setSplitRows([{ categoryId: '', amountText: '' }])}
              className="min-h-16 rounded-2xl border-2 border-dashed border-stone-400 bg-white px-5 text-xl font-semibold"
            >
              ✂️ Parte fue de otra cosa (dividir el gasto)
            </button>
          ) : (
            <fieldset className="flex flex-col gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-300">
              <legend className="px-1 text-xl font-semibold">¿Qué parte fue de otra cosa?</legend>
              <p className="text-lg text-stone-700">
                Por ejemplo, en el ticket del súper también compraste medicina. Lo demás queda en la categoría que elegiste arriba.
              </p>
              {splitRows.map((r, i) => {
                const rowError = splitTried ? split.rowErrors[i] : undefined;
                return (
                  <div key={i} className="flex flex-col gap-2 border-t-2 border-stone-200 pt-3">
                    <label className="flex flex-col gap-2 text-xl font-semibold">
                      ¿En qué fue?
                      <select
                        value={r.categoryId}
                        onChange={(e) => setSplitRows((rows) => rows.map((x, j) => (j === i ? { ...x, categoryId: e.target.value } : x)))}
                        className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal"
                      >
                        <option value="">Elige…</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                        ))}
                      </select>
                    </label>
                    <MoneyInput
                      label="¿Cuánto fue de esto?"
                      size="normal"
                      value={r.amountText}
                      onChange={(v) => setSplitRows((rows) => rows.map((x, j) => (j === i ? { ...x, amountText: v } : x)))}
                      error={rowError ?? false}
                    />
                    <button
                      type="button"
                      onClick={() => setSplitRows((rows) => rows.filter((_, j) => j !== i))}
                      className="min-h-12 self-start rounded-xl border-2 border-stone-300 px-4 text-lg"
                    >
                      Quitar esta parte
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => setSplitRows((rows) => [...rows, { categoryId: '', amountText: '' }])}
                className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold"
              >
                ➕ Agregar otra parte
              </button>
              {split.error ? (
                <p role="alert" className="text-lg font-semibold text-red-800">{split.error}</p>
              ) : (
                total !== null && (
                  <p className="text-lg">
                    A {mainName ? `«${mainName}»` : 'la categoría de arriba'} le quedan <strong>{formatMoney(split.rest)}</strong>.
                  </p>
                )
              )}
            </fieldset>
          ))}

        {!showTag ? (
          <button type="button" onClick={() => setShowTag(true)} className="min-h-16 rounded-2xl border-2 border-dashed border-stone-400 bg-white px-5 text-xl font-semibold">
            🏷️ Agregar una etiqueta (si quieres)
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            <label htmlFor={`${ids}-tag`} className="text-xl font-semibold">🏷️ Etiqueta</label>
            <input
              id={`${ids}-tag`}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              autoComplete="off"
              aria-describedby={`${ids}-tag-hint`}
              className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl"
            />
            <p id={`${ids}-tag-hint`} className="text-stone-600">Para juntar gastos de algo especial, como «Vacaciones» o «Boda de Ana»</p>
            {tags.length > 0 && (
              <div role="group" aria-label="Etiquetas usadas" className="flex flex-wrap gap-2">
                {tags.map((x) => (
                  <button
                    key={x}
                    type="button"
                    aria-pressed={tag.trim().toLowerCase() === x.toLowerCase()}
                    onClick={() => setTag(x)}
                    className={`min-h-12 rounded-full border-2 px-4 text-lg ${
                      tag.trim().toLowerCase() === x.toLowerCase() ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-white'
                    }`}
                  >
                    {x}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        </>
      )}

      {/* Barra fija justo encima del menú: guardar siempre a la vista, sin bajar. El aviso de «guardado» flota encima. */}
      <div ref={barRef} className="sticky bottom-[var(--nav-h,0px)] z-10 -mx-5 flex flex-col gap-2 bg-stone-50/95 px-5 pt-2 pb-3 backdrop-blur">
        <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white shadow-lg">
          {total ? `Guardar ${formatMoney(total)}` : t(k.save)}
        </button>
      </div>
    </form>
  );
}
