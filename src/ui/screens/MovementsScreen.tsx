/**
 * Pantalla "Mis movimientos" (`#/movimientos`): todo lo que gastaste, te llegó o pasaste entre cuentas en un mes,
 * agrupado por día, con filtros, búsqueda y, al tocar una línea, sus detalles y los botones para editarla o borrarla
 * (con Deshacer).
 *
 * Al escribir en la búsqueda se busca en todos los meses, salvo que se elija solo el que se está viendo.
 *
 * Se puede abrir ya filtrada desde la dirección: `?mes=2026-11`, `?ver=gastos|ingresos|cuentas`, `?cat=<id>`,
 * `?q=<búsqueda>` y `?en=mes|todos` (dónde buscar, si se eligió).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { syncBillReminders } from '../../bills/sync';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { listCategories, type Category } from '../../repos/categories';
import { listMovements, removeTransaction, restoreTransaction, undoMovementUpdate, type Movement } from '../../repos/transactions';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { monthLabel } from '../budgetText';
import { fullDate } from '../goalText';
import { MonthNav } from '../MonthNav';
import {
  filterMovements,
  groupByDay,
  listTotalText,
  movementAmount,
  movementKind,
  movementSubtitle,
  movementTitle,
  oneLinePerTransfer,
  type MovementFilter,
} from '../movementText';
import type { MovementsReturnState } from '../movementReturn';
import { useToast } from '../Toast';
import { currentMonth, today } from '../useMonth';

/** Cómo se escribe cada filtro en la dirección (`?ver=`), en palabras de la persona. */
const filterParam: Record<MovementFilter, string | null> = { all: null, expense: 'gastos', income: 'ingresos', transfer: 'cuentas' };
const filters: { value: MovementFilter; label: string }[] = [
  { value: 'all', label: 'Todo' },
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Ingresos' },
  { value: 'transfer', label: 'Entre cuentas' },
];
/** Cuántos movimientos se dibujan de golpe; los demás salen con un botón, para que la lista no se trabe. */
const PAGE = 100;

/** Lista de movimientos del mes, por día, con filtros y borrar con Deshacer. Se abre desde Mis gastos. */
export function MovementsScreen() {
  const db = useDb();
  const thisMonth = currentMonth();
  const [params, setParams] = useSearchParams();
  const requested = params.get('mes');
  const month = requested && /^\d{4}-\d{2}$/.test(requested) && requested <= thisMonth ? requested : thisMonth;
  const filter = (Object.keys(filterParam) as MovementFilter[]).find((k) => filterParam[k] === params.get('ver')) ?? 'all';
  const categoryId = params.get('cat');

  const [moves, setMoves] = useState<Movement[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  // Lo escrito vive aquí y no en la dirección: escribirlo ahí con cada tecla movería el cursor.
  const [search, setSearch] = useState(params.get('q') ?? '');
  /** Dónde buscar, si la persona lo eligió. Si no, todos los meses en cuanto escribe algo. */
  const chosenScope = params.get('en');
  const allMonths = chosenScope ? chosenScope === 'todos' : search.trim() !== '';
  const [limit, setLimit] = useState(PAGE);
  // Buscar y elegir categoría quedan plegados para que la lista se vea sin bajar; se abren solos si ya hay filtro.
  const [moreFilters, setMoreFilters] = useState(!!categoryId || search !== '' || !!chosenScope);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  /** Movimiento que se acaba de editar: se abre y se trae a la vista en cuanto carga la lista. */
  const focusId = useRef((location.state as MovementsReturnState | null)?.focusId ?? null);

  /** Número de la última carga pedida: si llega tarde una anterior (otro mes), se ignora. */
  const lastLoad = useRef(0);

  /** Carga los movimientos del mes elegido, o todos si se busca en todos los meses. */
  async function load() {
    const turn = ++lastLoad.current;
    const list = oneLinePerTransfer(await listMovements(db, allMonths ? null : month));
    if (turn !== lastLoad.current) return;
    // El que se acaba de editar debe quedar dibujado, aunque esté muy abajo.
    const at = filterMovements(list, filter, categoryId, search).findIndex((m) => m.id === focusId.current);
    if (at >= 0) setLimit((n) => Math.max(n, at + 1));
    setMoves(list);
  }

  useEffect(() => {
    Promise.all([listCategories(db, 'expense', { includeArchived: true }), listCategories(db, 'income', { includeArchived: true })]).then(([e, i]) => setCategories([...e, ...i]));
  }, [db]);

  // Deshacer puede llegar después de cambiar de mes: recarga con el mes que se ve en ese momento.
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    load();
    setOpenId(focusId.current);
    setConfirmId(null);
  }, [db, month, allMonths]);

  // Al cambiar lo que se busca, la lista vuelve a empezar por los más recientes.
  useEffect(() => {
    if (!focusId.current) setLimit(PAGE);
  }, [month, allMonths, filter, categoryId, search]);

  // Un momento después de dejar de escribir, la búsqueda pasa a la dirección: así se conserva al ir y volver de editar.
  useEffect(() => {
    if ((params.get('q') ?? '') === search.trim()) return;
    const timer = setTimeout(() => setParam('q', search.trim() || null), 300);
    return () => clearTimeout(timer);
  }, [params, search]);

  // Al regresar de editar: muestra el aviso con Deshacer y limpia el estado, para que no salga otra vez al volver aquí.
  useEffect(() => {
    const back = location.state as MovementsReturnState | null;
    if (!back?.focusId) return;
    if (back.saved) {
      const { message, undo } = back.saved;
      toast({
        message,
        success: 'done',
        onUndo: async () => {
          await undoMovementUpdate(db, undo);
          toast({ message: `${t('edit.undone')}.` });
          await loadRef.current();
          void syncBillReminders(db, today());
        },
      });
    }
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [db, location, navigate, toast]);

  useEffect(() => {
    if (!moves || !focusId.current) return;
    const row = document.getElementById(`mov-${focusId.current}`);
    focusId.current = null;
    row?.scrollIntoView({ block: 'center' });
    row?.querySelector('button')?.focus({ preventScroll: true });
  }, [moves]);

  /** Cambia un valor de la dirección (mes, filtro, categoría o búsqueda) sin agregar pasos al botón de regresar. */
  function setParam(key: 'mes' | 'ver' | 'cat' | 'q' | 'en', value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  /** Cambia de mes y regresa arriba. */
  function goTo(m: string) {
    setParam('mes', m === thisMonth ? null : m);
    window.scrollTo(0, 0);
  }

  /** Borra un movimiento (con su otra mitad o sus partes) y deja listo el Deshacer. */
  async function remove(id: string) {
    const rows = await removeTransaction(db, id);
    setConfirmId(null);
    setOpenId(null);
    if (rows.length) {
      toast({
        message: t('stats.deleted'),
        onUndo: async () => {
          await restoreTransaction(db, rows);
          toast({ message: t('expense.undone') });
          await loadRef.current();
        },
      });
    }
    await load();
  }

  const shown = useMemo(() => filterMovements(moves ?? [], filter, categoryId, search), [moves, filter, categoryId, search]);
  const days = useMemo(() => groupByDay(shown.slice(0, limit), today()), [shown, limit]);
  const category = categories.find((c) => c.id === categoryId);
  const narrowed = filter !== 'all' || !!categoryId || search.trim() !== '' || !!chosenScope;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t('movements.title')}</h1>
      {allMonths ? (
        <p className="flex min-h-14 items-center justify-center text-center text-xl font-bold">{t('movements.allMonths')}</p>
      ) : (
        <MonthNav month={month} lastMonth={thisMonth} onChange={goTo} />
      )}

      <section aria-label="Filtrar" className="flex flex-col gap-3">
        {/* En un renglón; con letra grande, los que no caben bajan al siguiente. */}
        <div className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setParam('ver', filterParam[f.value])}
              className={`min-h-14 min-w-min flex-[1_1_0%] rounded-2xl border-2 px-1.5 py-1 text-base leading-tight ${
                filter === f.value ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-surface'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2 text-lg">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div aria-live="polite" className="min-w-0 flex-[1_1_9em]">
            {moves === null ? (
              <p>…</p>
            ) : shown.length === 0 ? (
              <p>{narrowed ? t('movements.noMatch') : t('stats.noMovements')}</p>
            ) : (
              <p className="font-semibold">
                {category ? `${category.icon ?? ''} ${category.name}: `.trimStart() : ''}
                {listTotalText(shown, filter)}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-expanded={moreFilters}
            aria-controls="mas-filtros"
            onClick={() => setMoreFilters(!moreFilters)}
            className="ml-auto min-h-14 shrink-0 rounded-2xl border-2 border-stone-400 bg-surface px-4 font-semibold"
          >
            🔎 {moreFilters ? t('movements.hideSearch') : t('movements.showSearch')}
          </button>
        </div>
        {moreFilters && (
          <div id="mas-filtros" className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-lg font-semibold">
              {t('movements.search')}
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('movements.searchHint')}
                className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-lg font-normal"
              />
            </label>
            <fieldset>
              <legend className="mb-1 text-lg font-semibold">{t('movements.where')}</legend>
              <div className="grid grid-cols-2 gap-2">
                <Choice selected={allMonths} onClick={() => setParam('en', 'todos')}>{t('movements.allMonths')}</Choice>
                <Choice selected={!allMonths} onClick={() => setParam('en', 'mes')}>Solo {monthLabel(month).slice(0, -5).toLowerCase()}</Choice>
              </div>
            </fieldset>
            <label className="flex flex-col gap-1 text-lg font-semibold">
              {t('movements.category')}
              <select
                value={categoryId ?? ''}
                onChange={(e) => setParam('cat', e.target.value || null)}
                className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-lg font-normal"
              >
                <option value="">{t('movements.allCategories')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {narrowed && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setMoreFilters(false);
              setParams(month === thisMonth ? {} : { mes: month }, { replace: true });
            }}
            className="min-h-12 self-start rounded-xl border-2 border-stone-400 bg-surface px-4 font-semibold"
          >
            ✖️ {t('movements.clear')}
          </button>
        )}
        {moves !== null && moves.length === 0 && month === thisMonth && (
          <Link to="/gasto" className="font-bold text-emerald-900 underline">{t('home.addExpense')}</Link>
        )}
      </section>

      {days.map((day) => (
        <section key={day.date} aria-labelledby={`dia-${day.date}`} className="flex flex-col gap-2">
          <h2 id={`dia-${day.date}`} className="money-row border-b-2 border-stone-300 pb-1">
            <span className="text-xl font-bold">{day.label}</span>
            {day.spent > 0 && <span className="text-lg text-stone-700">Gastaste {formatMoney(day.spent)}</span>}
          </h2>
          <ul className="flex flex-col gap-2">
            {day.moves.map((m) => (
              <MovementRow
                key={m.id}
                m={m}
                open={openId === m.id}
                confirming={confirmId === m.id}
                onToggle={() => {
                  setOpenId(openId === m.id ? null : m.id);
                  setConfirmId(null);
                }}
                search={location.search}
                onAskDelete={() => setConfirmId(m.id)}
                onCancelDelete={() => setConfirmId(null)}
                onDelete={() => remove(m.id)}
              />
            ))}
          </ul>
        </section>
      ))}
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE)} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
          {t('movements.showOlder')}
        </button>
      )}
    </div>
  );
}

/** Una línea de la lista. Al tocarla se abre con los detalles y los botones para editar y borrar. */
function MovementRow({
  m,
  open,
  confirming,
  search,
  onToggle,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  m: Movement;
  open: boolean;
  confirming: boolean;
  /** Filtros de la lista (`?ver=gastos`), para regresar a ella igual después de editar. */
  search: string;
  onToggle: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const kind = movementKind(m);
  const icon = kind === 'transfer' ? '🔁' : (m.icon ?? (kind === 'income' ? '💰' : '🛒'));
  const detailsId = `detalle-${m.id}`;
  return (
    <li id={`mov-${m.id}`} className={`rounded-2xl bg-surface ring-1 ${open ? 'ring-2 ring-emerald-800' : 'ring-stone-200'}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={detailsId}
        className="flex w-full items-start gap-3 p-4 text-left"
      >
        <span aria-hidden="true" className="w-10 shrink-0 text-3xl">{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="money-row">
            <span className="text-lg font-semibold [overflow-wrap:anywhere]">{movementTitle(m)}</span>
            <span className={`text-lg font-bold tabular-nums ${kind === 'income' ? 'text-emerald-900' : ''}`}>{movementAmount(m)}</span>
          </span>
          <span className="money-row">
            <span className="text-base text-stone-700 [overflow-wrap:anywhere]">
              {movementSubtitle(m)}
              {m.tag ? ` · 🏷️ ${m.tag}` : ''}
              {m.note && !open ? ' · 📝' : ''}
            </span>
            <span className="text-base font-semibold text-emerald-900 underline">
              {open ? t('movements.less') : t('movements.more')}
            </span>
          </span>
        </span>
      </button>
      {open && (
        <div id={detailsId} className="flex flex-col gap-3 border-t-2 border-stone-200 p-4 text-lg">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-stone-700">Fecha</dt>
            <dd>{fullDate(m.date)}</dd>
            {kind !== 'transfer' && (
              <>
                <dt className="text-stone-700">Cuenta</dt>
                <dd>{m.accountName}</dd>
                <dt className="text-stone-700">Categoría</dt>
                <dd>{m.categoryName ?? 'Sin categoría'}</dd>
              </>
            )}
            {m.payee && (
              <>
                <dt className="text-stone-700">Dónde</dt>
                <dd className="[overflow-wrap:anywhere]">{m.payee}</dd>
              </>
            )}
            {m.tag && (
              <>
                <dt className="text-stone-700">Etiqueta</dt>
                <dd className="[overflow-wrap:anywhere]">{m.tag}</dd>
              </>
            )}
            {m.note && (
              <>
                <dt className="text-stone-700">Nota</dt>
                <dd className="[overflow-wrap:anywhere]">{m.note}</dd>
              </>
            )}
          </dl>
          {m.splitParts && <p className="text-stone-700">✂️ Parte de un gasto dividido en {m.splitParts}.</p>}
          {!m.transferId && !confirming && (
            <Link
              to={`/movimientos/${m.id}`}
              state={{ search }}
              className="flex min-h-14 items-center justify-center rounded-xl bg-emerald-800 px-4 text-lg font-bold text-white"
            >
              ✏️&nbsp;{t('movements.edit')}
            </Link>
          )}
          {m.fromBill ? (
            <p>
              Es el pago de un recibo. Para quitarlo, entra a{' '}
              <Link to="/recibos" className="font-bold text-emerald-900 underline">{t('nav.bills')}</Link>.
            </p>
          ) : confirming ? (
            <div role="group" aria-label={t('stats.deleteConfirm')} className="flex flex-col gap-2 rounded-xl bg-red-50 p-3 ring-2 ring-red-700">
              <p className="font-semibold text-red-900">
                {t('stats.deleteConfirm')}
                {kind === 'transfer' ? ' Se quita de las dos cuentas.' : ''}
                {m.splitParts ? ` Se quita el gasto completo, con sus ${m.splitParts} partes.` : ''}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={onDelete} className="min-h-14 rounded-xl bg-red-800 px-3 text-lg font-bold text-white">
                  {t('stats.deleteYes')}
                </button>
                <button type="button" onClick={onCancelDelete} className="min-h-14 rounded-xl border-2 border-stone-400 bg-surface px-3 text-lg font-semibold">
                  {t('stats.deleteNo')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={onAskDelete} className="min-h-12 self-start rounded-xl border-2 border-stone-400 bg-surface px-4 font-semibold">
              🗑️ {t('stats.delete')}
            </button>
          )}
        </div>
      )}
    </li>
  );
}
