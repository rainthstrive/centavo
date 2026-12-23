import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { t, type MessageKey } from '../../i18n';
import { formatMoney, parseAmount } from '../../money/money';
import { showMoney } from '../privacy';
import { getAccount, listAccounts, type Account } from '../../repos/accounts';
import { listCategories, type Category } from '../../repos/categories';
import {
  addExpense,
  addIncome,
  addSplitExpense,
  deleteSplit,
  deleteTransaction,
  getEditableMovement,
  updateMovement,
  type EditableMovement,
} from '../../repos/transactions';
import { movementsReturn } from '../movementReturn';
import { checkSplit, type SplitRow } from '../split';
import { budgetFor } from '../../repos/budgets';
import { MSI_OPTIONS, setMsi } from '../../repos/cards';
import { Choice } from '../Choice';
import { budgetAlert } from '../budgetText';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { useFixedBarHeight, useToast } from '../Toast';
import { lessMotion } from '../effects';
import { clearDraft, keepDraft, peekDraft, type When } from '../movementDraft';
import { dayBefore, dayLabel } from '../movementText';
import { today } from '../useMonth';
import { getSetting, setSetting } from '../../repos/settings';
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

/** Desplazamiento suave, salvo que la persona no quiera animaciones. */
const smoothScroll = (): ScrollBehavior =>
  lessMotion() ? 'auto' : 'smooth';

/** Ajuste con la última cuenta usada; una para gastos y otra para ingresos. */
const lastAccountKey = (kind: Kind) => `lastAccount.${kind}`;

/** Pantalla "Gasté" (`#/gasto`). */
export const ExpenseScreen = () => <MovementScreen kind="expense" />;
/** Pantalla "Me llegó dinero" (`#/ingreso`). */
export const IncomeScreen = () => <MovementScreen kind="income" />;

/**
 * Pantalla para corregir un gasto o ingreso ya registrado (`#/movimientos/:id`), desde «Editar» en Mis movimientos.
 * Es el mismo formulario de Gasté, ya lleno, más la fecha.
 */
export function EditMovementScreen() {
  const db = useDb();
  const { id = '' } = useParams();
  const [movement, setMovement] = useState<EditableMovement | null | undefined>(undefined);
  useEffect(() => {
    setMovement(undefined);
    getEditableMovement(db, id).then((m) => setMovement(m ?? null));
  }, [db, id]);

  if (movement === undefined) return null;
  if (movement === null) {
    return (
      <div className="flex flex-col gap-4 text-xl">
        <p>{t('edit.missing')}</p>
        <Link to="/movimientos" replace className="font-bold text-emerald-900 underline">{t('movements.seeAll')}</Link>
      </div>
    );
  }
  return <MovementScreen key={movement.id} kind={movement.kind} editing={movement} />;
}

/** Centavos como los escribiría la persona en el campo: 15000 → "150", 8550 → "85.50". */
const amountInput = (cents: number) => (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);

/**
 * Registrar un gasto o un ingreso en una sola pantalla: cuánto, en qué
 * y (si hay más de una) en qué cuenta. Siempre se puede deshacer.
 * Con `editing` corrige ese movimiento en lugar de crear uno, y al guardar regresa a Mis movimientos.
 */
function MovementScreen({ kind, editing }: { kind: Kind; editing?: EditableMovement }) {
  const db = useDb();
  const navigate = useNavigate();
  const { state: linkState } = useLocation();
  /** Los filtros que tenía Mis movimientos al tocar «Editar», para regresar a la misma lista. */
  const listSearch: string = linkState?.search ?? '';
  const k = text[kind];
  /** Lo que había escrito antes de ir a crear una categoría, si viene de ahí. */
  const [draft] = useState(() => (editing ? null : peekDraft(kind)));
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [amountText, setAmountText] = useState(() => (editing ? amountInput(editing.parts.reduce((sum, p) => sum + p.amount, 0)) : (draft?.amountText ?? '')));
  const [categoryId, setCategoryId] = useState<string | null>(editing?.parts[0]?.categoryId ?? draft?.categoryId ?? null);
  const [accountId, setAccountId] = useState<string | null>(editing?.accountId ?? draft?.accountId ?? null);
  /** Al registrar casi siempre es hoy; «Ayer» está a un toque y «Otro día» abre la fecha. Al editar se ve la fecha. */
  const [when, setWhen] = useState<When>(editing ? 'other' : (draft?.when ?? 'today'));
  const [date, setDate] = useState(editing?.date ?? draft?.date ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [errors, setErrors] = useState<{ amount?: boolean; category?: boolean; date?: boolean }>({});
  const [msiMonths, setMsiMonths] = useState<number | null>(editing?.msiMonths ?? draft?.msiMonths ?? null);
  /** Partes de otras categorías cuando se divide el gasto (vacío = no se divide). */
  const [splitRows, setSplitRows] = useState<SplitRow[]>(() =>
    editing
      ? editing.parts.slice(1).map((p) => ({ categoryId: p.categoryId ?? '', amountText: amountInput(p.amount) }))
      : (draft?.splitRows ?? []),
  );
  const [splitTried, setSplitTried] = useState(false);
  const [payee, setPayee] = useState(editing?.payee ?? draft?.payee ?? '');
  const [payees, setPayees] = useState<string[]>([]);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [showTag, setShowTag] = useState(!!(editing?.tag || draft?.tag));
  /** Lugar, dividir y etiqueta van cerrados: casi nunca se usan y alargaban la pantalla. */
  const [showMore, setShowMore] = useState(
    editing ? !!editing.payee || !!editing.tag || editing.parts.length > 1 : (draft?.showMore ?? false),
  );
  /** La cuenta se muestra en una línea («Pagaste con: Efectivo») y se abre la lista solo para cambiarla. */
  const [pickAccount, setPickAccount] = useState(false);
  const [tag, setTag] = useState(editing?.tag ?? draft?.tag ?? '');
  const [tags, setTags] = useState<string[]>([]);
  const ids = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  /** Evita que dos toques seguidos guarden la edición dos veces (el segundo dejaría Deshacer sin efecto). */
  const saving = useRef(false);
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
  // Al editar cuenta como elegida: corregir el lugar no debe cambiar la categoría sin avisar.
  const [picked, setPicked] = useState(!!editing || !!draft?.categoryId);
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
    // El borrador ya se copió a la pantalla; se olvida para que no aparezca otra vez la próxima vez.
    clearDraft();
    loadLabels();
    // Al editar, una categoría escondida que ya usa este gasto se ofrece también, para no perderla de vista.
    const used = new Set(editing?.parts.map((p) => p.categoryId));
    listCategories(db, editing?.categoryKind ?? kind, { includeArchived: true }).then((list) =>
      setCategories(list.filter((c) => !c.archived || used.has(c.id))),
    );
    listAccounts(db).then(async (list) => {
      // Un gasto viejo puede ser de una cuenta que ya se quitó: se ofrece también, para no moverlo de cuenta sin querer.
      const own = editing && !list.some((a) => a.id === editing.accountId) ? await getAccount(db, editing.accountId) : undefined;
      setAccounts(own ? [...list, own] : list);
      // Empieza en la cuenta de la última vez, si todavía está en la lista.
      const last = editing ? null : await getSetting(db, lastAccountKey(kind));
      setAccountId((current) => current ?? list.find((a) => a.id === last)?.id ?? list[0]?.id ?? null);
    });
  }, [db, kind, editing]);

  /** Con tarjeta de crédito se ofrece pagar a meses sin intereses. */
  const isCredit = accounts.find((a) => a.id === accountId)?.type === 'credit';

  /** El último día que se puede elegir: hoy, o el que ya tenía si venía con fecha futura (por ejemplo, del banco). */
  const maxDate = editing && editing.date > today() ? editing.date : today();
  /** El día elegido, 'YYYY-MM-DD'; vacío si falta escribirlo. */
  const chosenDate = when === 'today' ? today() : when === 'yesterday' ? dayBefore(today()) : date;

  /** Va a crear una categoría guardando lo escrito, para seguir donde iba al regresar. */
  function newCategory() {
    keepDraft({ kind, amountText, categoryId, accountId, when, date, payee, tag, msiMonths, splitRows, showMore });
    navigate(`/categorias/nueva?regresar=1${kind === 'income' ? '&tipo=ingresos' : ''}`);
  }

  /** Vuelve a Mis movimientos con los mismos filtros, abierto en el movimiento que se estaba editando. */
  function backToList(id: string, month: string, saved?: Parameters<typeof movementsReturn>[0]['saved']) {
    const { to, state } = movementsReturn({ search: listSearch, month, thisMonth: today().slice(0, 7), focusId: id, saved });
    navigate(to, { replace: true, state });
  }

  /** Guarda los cambios de un movimiento que ya existía. El aviso con Deshacer sale en Mis movimientos. */
  async function saveEdit(movement: EditableMovement, amount: number, mainCategory: string, account: string) {
    // Sin las cuentas todavía no se sabe si es tarjeta, y se perderían los meses sin intereses.
    if (saving.current || accounts.length === 0) return;
    let parts = [{ categoryId: mainCategory, amount }];
    if (splitRows.length > 0) {
      setSplitTried(true);
      const checked = checkSplit(amount, mainCategory, splitRows);
      if (!checked.parts) return;
      parts = checked.parts;
    }
    saving.current = true;
    try {
      const undoData = await updateMovement(db, movement.id, {
        accountId: account,
        date,
        payee,
        tag,
        note,
        parts,
        msiMonths: kind === 'expense' && isCredit ? msiMonths : null,
      });
      const month = date.slice(0, 7);
      const alerts: string[] = [];
      // El límite es del mes en curso: avisar por un gasto de hace meses solo confundiría.
      if (kind === 'expense' && month === today().slice(0, 7)) {
        for (const categoryId of new Set(parts.map((p) => p.categoryId))) {
          const a = budgetAlert(await budgetFor(db, categoryId, month));
          if (a) alerts.push(a);
        }
      }
      void syncBillReminders(db, today());
      const focusId = undoData.ids.includes(movement.id) ? movement.id : undoData.ids[0]!;
      backToList(focusId, month, { message: [`${t('edit.saved')}.`, ...alerts].join(' '), undo: undoData });
    } finally {
      saving.current = false;
    }
  }

  /**
   * Valida, guarda y deja la pantalla lista para el siguiente. Lo confirma con un aviso breve (`useToast`) con
   * Deshacer, que también dice si el gasto acerca o rebasa el límite de su categoría.
   */
  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    const badDate = !chosenDate || chosenDate > maxDate;
    setErrors({ amount: !amount, category: !categoryId, date: badDate });
    // El botón de guardar siempre está a la vista; si falta algo, llevamos a la persona justo ahí.
    if (!amount) {
      amountRef.current?.focus();
      return;
    }
    if (!categoryId) {
      // Cierra el teclado, que si no taparía justo lo que falta elegir.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      categoryRef.current?.scrollIntoView({ behavior: smoothScroll(), block: 'start' });
      return;
    }
    if (badDate) {
      dateRef.current?.focus();
      return;
    }
    if (!accountId) return;
    if (editing) return saveEdit(editing, amount, categoryId, accountId);
    const day = chosenDate;
    const month = day.slice(0, 7);
    // El límite es del mes en curso: avisar por un gasto de otro mes solo confundiría.
    const checkLimit = kind === 'expense' && month === today().slice(0, 7);
    /** «ayer» o la fecha, solo si no fue hoy, para confirmar en qué día quedó. */
    const onDay = day === today() ? '' : `, ${dayLabel(day, today()).toLowerCase()}`;
    if (splitRows.length > 0) {
      // Gasto dividido: a la categoría elegida arriba le queda lo que no se repartió en las partes.
      setSplitTried(true);
      const split = checkSplit(amount, categoryId, splitRows);
      if (!split.parts) return;
      const splitId = await addSplitExpense(db, { accountId, date: day, payee, tag, parts: split.parts });
      const name = (id: string) => categories.find((c) => c.id === id)?.name ?? '';
      const alerts = [];
      for (const p of checkLimit ? split.parts : []) {
        const a = budgetAlert(await budgetFor(db, p.categoryId, month));
        if (a) alerts.push(a);
      }
      toast({
        message: `${t(k.saved)}: ${showMoney(amount)}${onDay}, dividido en ${split.parts.map((p) => `${name(p.categoryId)} ${showMoney(p.amount)}`).join(', ')}.${alerts.length ? ` ${alerts.join(' ')}` : ''}`,
        onUndo: () => undo({ split: true, id: splitId }),
        success: 'expense',
      });
    } else {
      const movement = { accountId, categoryId, amount, date: day, payee, tag };
      const id = kind === 'expense' ? await addExpense(db, movement) : await addIncome(db, movement);
      const months = kind === 'expense' && isCredit ? msiMonths : null;
      if (months) await setMsi(db, id, months);
      const alert = checkLimit ? budgetAlert(await budgetFor(db, categoryId, month)) : null;
      toast({
        message: `${t(k.saved)}: ${showMoney(amount)}${months ? ` a ${months} meses sin intereses` : ''}${onDay}.${alert ? ` ${alert}` : ''}`,
        onUndo: () => undo({ split: false, id }),
        success: kind,
      });
    }
    void setSetting(db, lastAccountKey(kind), accountId);
    setSplitRows([]);
    setSplitTried(false);
    // El siguiente vuelve a ser de hoy: dejar «Ayer» puesto haría anotar mal los que siguen.
    setWhen('today');
    setDate('');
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
  // Al anotar, la persona está escribiendo estas cantidades; al editar ya estaban guardadas y pueden ir ocultas.
  const money = editing ? showMoney : formatMoney;
  const split = checkSplit(total, categoryId, splitRows, money);
  const mainName = categories.find((c) => c.id === categoryId)?.name;

  const dateField = (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${ids}-date`} className="text-xl font-semibold">{t(editing ? 'edit.date' : 'when.pick')}</label>
      <input
        id={`${ids}-date`}
        ref={dateRef}
        type="date"
        max={maxDate}
        value={date}
        onChange={(e) => {
          setDate(e.target.value);
          setErrors((er) => ({ ...er, date: false }));
        }}
        aria-invalid={errors.date || undefined}
        aria-describedby={errors.date ? `${ids}-date-error` : undefined}
        className="min-h-16 w-full min-w-0 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl"
      />
      {errors.date && <p id={`${ids}-date-error`} className="font-semibold text-red-900">{t('edit.dateError')}</p>}
    </div>
  );

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{editing ? t(kind === 'expense' ? 'edit.expenseTitle' : 'edit.incomeTitle') : t(k.title)}</h1>

      <MoneyInput
        label={t(k.amount)}
        value={amountText}
        inputRef={amountRef}
        autoFocus={!editing && !draft}
        onChange={(v) => {
          setAmountText(v);
          setErrors((er) => ({ ...er, amount: false }));
        }}
        hint={t('expense.amountHint')}
        error={errors.amount && t('expense.amountError')}
      />

      {editing && dateField}

      <fieldset ref={categoryRef} className="flex scroll-mt-6 flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t(k.category)}</legend>
        {suggested && suggested === categoryId && payee.trim() && (
          <p className="text-lg text-emerald-900">
            Elegimos «{categories.find((c) => c.id === categoryId)?.name}», como la última vez en {payee.trim()}. Puedes cambiarla.
          </p>
        )}
        {errors.category && <p className="font-semibold text-red-900">{t(k.categoryError)}</p>}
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
                  selected ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-surface'
                }`}
              >
                <span aria-hidden="true" className={`text-3xl ${selected ? 'pop' : ''}`}>{c.icon}</span>
                <span className="min-w-0 max-w-full hyphens-auto [overflow-wrap:anywhere]">{c.name}</span>
                {selected && <span className="sr-only"> (elegida)</span>}
              </button>
            );
          })}
          {!editing && (
            <button
              type="button"
              onClick={newCategory}
              className="flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-stone-400 bg-surface px-1 py-2 text-center text-base leading-tight"
            >
              <span aria-hidden="true" className="text-3xl">➕</span>
              {t('categories.other')}
              <span className="sr-only"> categoría</span>
            </button>
          )}
        </div>
      </fieldset>

      {!editing && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-xl font-semibold">{t('edit.date')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {(['today', 'yesterday', 'other'] as const).map((w) => (
              <Choice
                key={w}
                selected={when === w}
                onClick={() => {
                  setWhen(w);
                  setErrors((er) => ({ ...er, date: false }));
                }}
              >
                {t(`when.${w}`)}
              </Choice>
            ))}
          </div>
          {when === 'other' && dateField}
        </fieldset>
      )}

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
          className="min-h-16 rounded-2xl border-2 border-dashed border-stone-400 bg-surface px-5 text-xl font-semibold"
        >
          {kind === 'expense' ? (editing?.fromBill ? 'Más opciones: dónde fue, etiqueta' : 'Más opciones: dónde fue, dividir, etiqueta') : 'Más opciones: de dónde vino, etiqueta'}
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
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl"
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
                    payee.trim().toLowerCase() === p.toLowerCase() ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-surface'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>

        {kind === 'expense' && !editing?.fromBill &&
          (splitRows.length === 0 ? (
            <button
              type="button"
              onClick={() => setSplitRows([{ categoryId: '', amountText: '' }])}
              className="min-h-16 rounded-2xl border-2 border-dashed border-stone-400 bg-surface px-5 text-xl font-semibold"
            >
              ✂️ Parte fue de otra cosa (dividir el gasto)
            </button>
          ) : (
            <fieldset className="flex min-w-0 flex-col gap-4 rounded-2xl bg-surface p-4 ring-1 ring-stone-300">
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
                        className="min-h-16 w-full min-w-0 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl font-normal"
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
                className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold"
              >
                ➕ Agregar otra parte
              </button>
              {split.error ? (
                <p role="alert" className="text-lg font-semibold text-red-900">{split.error}</p>
              ) : (
                total !== null && (
                  <p className="text-lg">
                    A {mainName ? `«${mainName}»` : 'la categoría de arriba'} le quedan <strong>{money(split.rest)}</strong>.
                  </p>
                )
              )}
            </fieldset>
          ))}

        {!showTag ? (
          <button type="button" onClick={() => setShowTag(true)} className="min-h-16 rounded-2xl border-2 border-dashed border-stone-400 bg-surface px-5 text-xl font-semibold">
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
              className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl"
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
                      tag.trim().toLowerCase() === x.toLowerCase() ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-surface'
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

      {/* La nota no se escribe en Gasté: la traen las facturas. En un recibo dice qué vencimiento cubrió y no se toca. */}
      {editing?.note && !editing.fromBill && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-note`} className="text-xl font-semibold">📝 {t('edit.note')}</label>
          <input
            id={`${ids}-note`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoComplete="off"
            className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl"
          />
        </div>
      )}

      {editing && (
        <button
          type="button"
          onClick={() => backToList(editing.id, editing.date.slice(0, 7))}
          className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold"
        >
          {t('edit.cancel')}
        </button>
      )}

      {/* Barra fija justo encima del menú: guardar siempre a la vista, sin bajar. El aviso de «guardado» flota encima. */}
      <div ref={barRef} className="sticky bottom-[var(--nav-h,0px)] z-10 -mx-5 flex flex-col gap-2 bg-stone-50/95 px-5 pt-2 pb-3 backdrop-blur">
        <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white shadow-lg">
          {editing ? t('edit.save') : total ? `Guardar ${formatMoney(total)}` : t(k.save)}
        </button>
      </div>
    </form>
  );
}
