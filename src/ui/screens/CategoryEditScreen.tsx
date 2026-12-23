import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { t } from '../../i18n';
import { addCategory, CategoryError, getCategory, setCategoryArchived, updateCategory, type Category } from '../../repos/categories';
import { useDb } from '../DbContext';
import { peekDraft, pickInDraft } from '../movementDraft';

/** Iconos que se ofrecen, con lo que un lector de pantalla dice de cada uno. */
const icons: [string, string][] = [
  ['🐶', 'Perro'], ['🐱', 'Gato'], ['👶', 'Bebé'], ['👵', 'Familia'], ['💇', 'Corte de pelo'], ['💄', 'Belleza'],
  ['🏋️', 'Ejercicio'], ['⚽', 'Deporte'], ['✈️', 'Viaje'], ['🚌', 'Camión'], ['🚗', 'Coche'], ['🔧', 'Reparación'],
  ['☕', 'Café'], ['🍺', 'Bebidas'], ['🎂', 'Pastel'], ['🎁', 'Regalo'], ['🎮', 'Videojuegos'], ['🎵', 'Música'],
  ['📚', 'Libros'], ['💻', 'Computadora'], ['📱', 'Celular'], ['🛋️', 'Muebles'], ['🧹', 'Limpieza'], ['🪴', 'Plantas'],
  ['⛪', 'Iglesia'], ['🙏', 'Donativo'], ['🏥', 'Hospital'], ['🛡️', 'Seguro'], ['💳', 'Tarjeta'], ['🏪', 'Tienda'],
  ['🧾', 'Recibo'], ['💵', 'Dinero'], ['🤝', 'Trato'], ['⭐', 'Estrella'], ['🏷️', 'Etiqueta'], ['📦', 'Caja'],
];

/**
 * Crear (`#/categorias/nueva`) o cambiar (`#/categorias/:id`) una categoría: nombre e icono, y esconderla.
 * Si se llegó desde Gasté con «Otra», al guardar regresa ahí con la nueva ya elegida y todo lo escrito.
 */
export function CategoryEditScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const ids = useId();
  const [existing, setExisting] = useState<Category | null | undefined>(id ? undefined : null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🏷️');
  const [error, setError] = useState('');
  const [hideError, setHideError] = useState('');
  const kind = existing?.kind ?? (params.get('tipo') === 'ingresos' ? 'income' : 'expense');

  useEffect(() => {
    if (!id) return;
    getCategory(db, id).then((c) => {
      setExisting(c ?? null);
      if (!c) return;
      setName(c.name);
      setIcon(c.icon ?? '🏷️');
    });
  }, [db, id]);

  /** Regresa a la lista de categorías con un aviso de lo que pasó. */
  const back = (saved: string) => navigate(`/categorias${kind === 'income' ? '?tipo=ingresos' : ''}`, { replace: true, state: { saved } });

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      if (existing) {
        await updateCategory(db, existing.id, { name, icon });
        back(t('categories.saved'));
        return;
      }
      const newId = await addCategory(db, kind, { name, icon });
      if (params.has('regresar') && peekDraft(kind)) {
        pickInDraft(newId);
        navigate(-1);
      } else back(t('categories.saved'));
    } catch (err) {
      if (!(err instanceof CategoryError)) throw err;
      setError(err.message);
      document.getElementById(`${ids}-name`)?.focus();
    }
  }

  async function hide() {
    try {
      await setCategoryArchived(db, existing!.id, true);
      back(`Escondimos «${existing!.name}». Lo que ya anotaste ahí se queda.`);
    } catch (err) {
      if (!(err instanceof CategoryError)) throw err;
      setHideError(err.message);
    }
  }

  if (existing === undefined) return null;
  if (id && !existing) return <p className="text-xl">{t('categories.missing')}</p>;

  // El icono que ya tenía sale primero si no está entre los que se ofrecen (como el 🛒 de Súper).
  const own = existing?.icon;
  const shownIcons: [string, string][] = own && !icons.some(([i]) => i === own) ? [[own, 'El que ya tenía'], ...icons] : icons;
  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{existing ? t('categories.editTitle') : t(kind === 'income' ? 'categories.newIncome' : 'categories.newExpense')}</h1>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${ids}-name`} className="text-xl font-semibold">{t('categories.name')}</label>
        <input
          id={`${ids}-name`}
          value={name}
          maxLength={60}
          autoComplete="off"
          autoFocus={!existing}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          aria-invalid={!!error || undefined}
          aria-describedby={`${ids}-hint`}
          className="min-h-16 w-full min-w-0 rounded-2xl border-2 border-stone-400 bg-surface px-4 text-xl"
        />
        <p id={`${ids}-hint`} className={error ? 'font-semibold text-red-900' : 'text-stone-600'}>
          {error || t(kind === 'income' ? 'categories.incomeHint' : 'categories.expenseHint')}
        </p>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t('categories.icon')}</legend>
        <div className="grid grid-cols-5 gap-2">
          {shownIcons.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-label={label}
              aria-pressed={icon === value}
              onClick={() => setIcon(value)}
              className={`flex min-h-14 items-center justify-center rounded-2xl border-2 text-3xl ${
                icon === value ? 'border-emerald-800 bg-emerald-50 ring-2 ring-emerald-800' : 'border-stone-300 bg-surface'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </fieldset>
      {existing && !existing.archived && (
        <div className="flex flex-col gap-2 border-t-2 border-stone-200 pt-6">
          <button type="button" onClick={() => void hide()} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-surface px-5 text-xl font-semibold">
            {t('categories.hide')}
          </button>
          <p role={hideError ? 'alert' : undefined} className={hideError ? 'font-semibold text-red-900' : 'text-lg text-stone-700'}>
            {hideError || t('categories.hideHint')}
          </p>
        </div>
      )}
      {/* Fija encima del menú, como en Gasté: con tantos dibujos, guardar quedaría muy abajo. */}
      <div className="sticky bottom-[var(--nav-h,0px)] z-10 -mx-5 flex flex-col bg-stone-50/95 px-5 pt-2 pb-3 backdrop-blur">
        <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white shadow-lg">
          {t('categories.save')}
        </button>
      </div>
    </form>
  );
}
