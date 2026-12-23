import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { t } from '../../i18n';
import { listCategories, setCategoryArchived, type Category } from '../../repos/categories';
import { BigLink } from '../BigButton';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { useToast } from '../Toast';

/**
 * Pantalla "Mis categorías" (`#/categorias`, se abre desde Más): las de gastos o ingresos, para cambiarles nombre e
 * icono, agregar otras o volver a mostrar las escondidas. `?tipo=ingresos` abre las de ingresos.
 */
export function CategoriesScreen() {
  const db = useDb();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const saved = (location.state as { saved?: string } | null)?.saved;
  const [params, setParams] = useSearchParams();
  const kind = params.get('tipo') === 'ingresos' ? 'income' : 'expense';
  const [categories, setCategories] = useState<Category[]>([]);

  async function load() {
    setCategories(await listCategories(db, kind, { includeArchived: true }));
  }

  useEffect(() => {
    void load();
  }, [db, kind]);

  // Si venimos de guardar o esconder una, lo confirmamos una sola vez (se quita del estado para no repetirlo al volver).
  useEffect(() => {
    if (!saved) return;
    toast({ message: saved });
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [location.key]);

  async function show(c: Category) {
    await setCategoryArchived(db, c.id, false);
    await load();
    toast({ message: `«${c.name}» ya se ve otra vez al anotar.` });
  }

  const hidden = categories.filter((c) => c.archived);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('categories.title')}</h1>
      <p className="text-xl">{t('categories.intro')}</p>
      <div className="grid grid-cols-2 gap-2">
        <Choice selected={kind === 'expense'} onClick={() => setParams({}, { replace: true })}>Gastos</Choice>
        <Choice selected={kind === 'income'} onClick={() => setParams({ tipo: 'ingresos' }, { replace: true })}>Ingresos</Choice>
      </div>
      <BigLink to={`/categorias/nueva${kind === 'income' ? '?tipo=ingresos' : ''}`} icon="➕" label={t('categories.add')} />
      <ul className="flex flex-col gap-3">
        {categories.filter((c) => !c.archived).map((c) => (
          <li key={c.id}>
            <Link to={`/categorias/${c.id}`} className="list-card min-h-16 rounded-2xl border-2 border-stone-300 bg-surface px-4 py-3">
              <span aria-hidden="true" className="text-3xl">{c.icon}</span>
              <span><span className="text-xl font-semibold">{c.name}</span></span>
              <span className="text-lg font-bold text-emerald-900 underline">{t('accounts.edit')}</span>
            </Link>
          </li>
        ))}
      </ul>
      {hidden.length > 0 && (
        <section aria-labelledby="escondidas" className="flex flex-col gap-3">
          <h2 id="escondidas" className="text-2xl font-bold">{t('categories.hidden')}</h2>
          <ul className="flex flex-col gap-3">
            {hidden.map((c) => (
              <li key={c.id} className="list-card min-h-16 rounded-2xl border-2 border-dashed border-stone-400 bg-surface px-4 py-3">
                <span aria-hidden="true" className="text-3xl">{c.icon}</span>
                <span><span className="text-xl">{c.name}</span></span>
                <button type="button" onClick={() => void show(c)} className="min-h-12 text-lg font-bold text-emerald-900 underline">
                  {t('categories.show')}<span className="sr-only"> {c.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
