import type { Db } from '../db/types';
import { newId } from '../db/id';
import { cleanLabel } from './transactions';

/**
 * Categorías de gastos e ingresos (Súper, Renta, Sueldo…). Las primeras se crean en `db/seed.ts`; la persona puede
 * agregar, renombrar y esconder. Nunca se borran: los movimientos viejos siguen apuntando a ellas.
 */

/** Una categoría. `kind` dice si es de gastos o de ingresos. */
export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  icon: string | null;
  /** Escondida: no se ofrece al anotar, pero lo ya anotado la conserva. */
  archived: boolean;
  /** Nombre con el que venía de fábrica, aunque se haya renombrado. En una propia es su nombre. */
  baseName: string;
}

/** Lo que la persona escribe al crear o cambiar una categoría. */
export interface CategoryInput {
  name: string;
  icon: string;
}

/** Error con un mensaje para la persona (nombre vacío, repetido…). */
export class CategoryError extends Error {}

const select = 'SELECT id, name, kind, icon, archived, COALESCE(base_name, name) AS baseName FROM categories';
/** SQLite guarda los sí/no como 0 y 1. */
const toCategory = (c: Category): Category => ({ ...c, archived: Boolean(c.archived) });

/**
 * Categorías de un tipo, en el orden en que se muestran (las de fábrica y luego las propias). Nunca se reordenan
 * solas, para que cada botón siga en su lugar. Sin las escondidas, salvo que se pida con `includeArchived`.
 */
export async function listCategories(db: Db, kind: Category['kind'], opts: { includeArchived?: boolean } = {}): Promise<Category[]> {
  const rows = await db.query<Category>(
    `${select} WHERE kind = ?${opts.includeArchived ? '' : ' AND archived = 0'} ORDER BY sort_order, name`,
    [kind],
  );
  return rows.map(toCategory);
}

/** Una categoría por id, aunque esté escondida; undefined si no existe. */
export async function getCategory(db: Db, id: string): Promise<Category | undefined> {
  const [row] = await db.query<Category>(`${select} WHERE id = ?`, [id]);
  return row && toCategory(row);
}

/** Id de una categoría por el nombre con el que venía de fábrica, aunque se haya renombrado o escondido. */
export async function categoryIdByBaseName(db: Db, kind: Category['kind'], baseName: string): Promise<string | null> {
  // Si alguien renombró «Agua» y luego creó otra «Agua», gana la de fábrica.
  const [row] = await db.query<{ id: string }>(
    'SELECT id FROM categories WHERE kind = ? AND COALESCE(base_name, name) = ? ORDER BY base_name IS NULL, sort_order LIMIT 1',
    [kind, baseName],
  );
  return row?.id ?? null;
}

/** Limpia el nombre y revisa que no esté vacío ni repetido en su tipo (`exceptId` es la que se está cambiando). */
async function checkName(db: Db, kind: Category['kind'], input: string, exceptId?: string): Promise<string> {
  const name = cleanLabel(input);
  if (!name) throw new CategoryError('Escribe un nombre para la categoría');
  // Se compara aquí y no en SQL: SQLite no junta mayúsculas y minúsculas con acento («Útiles» y «útiles»).
  const same = (a: string) => a.toLocaleLowerCase('es') === name.toLocaleLowerCase('es');
  const twin = (await listCategories(db, kind, { includeArchived: true })).find((c) => c.id !== exceptId && same(c.name));
  if (twin) throw new CategoryError(twin.archived ? `Ya tienes «${twin.name}», pero está escondida. Puedes volver a mostrarla.` : `Ya tienes una categoría «${twin.name}»`);
  return name;
}

/** Crea una categoría al final de las de su tipo y devuelve su id. */
export async function addCategory(db: Db, kind: Category['kind'], c: CategoryInput): Promise<string> {
  const name = await checkName(db, kind, c.name);
  const id = newId();
  await db.run(
    `INSERT INTO categories (id, name, kind, icon, sort_order)
     VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM categories))`,
    [id, name, kind, c.icon],
  );
  return id;
}

/** Cambia nombre e icono. Todo lo anotado antes se ve con el nombre nuevo. */
export async function updateCategory(db: Db, id: string, c: CategoryInput): Promise<void> {
  const current = await getCategory(db, id);
  if (!current) throw new CategoryError('Esta categoría ya no está');
  const name = await checkName(db, current.kind, c.name, id);
  // En las expresiones de un UPDATE, `name` todavía es el nombre anterior.
  await db.run('UPDATE categories SET base_name = COALESCE(base_name, name), name = ?, icon = ? WHERE id = ?', [name, c.icon, id]);
}

/** Esconde o vuelve a mostrar una categoría. Siempre queda al menos una a la vista de cada tipo. */
export async function setCategoryArchived(db: Db, id: string, archived: boolean): Promise<void> {
  const current = await getCategory(db, id);
  if (!current) throw new CategoryError('Esta categoría ya no está');
  if (archived && !(await listCategories(db, current.kind)).some((c) => c.id !== id)) {
    throw new CategoryError('Necesitas al menos una categoría a la vista');
  }
  await db.run('UPDATE categories SET archived = ? WHERE id = ?', [archived ? 1 : 0, id]);
}
