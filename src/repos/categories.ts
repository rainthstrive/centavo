import type { Db } from '../db/types';

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  icon: string | null;
}

export function listCategories(db: Db, kind: Category['kind']): Promise<Category[]> {
  return db.query<Category>(
    'SELECT id, name, kind, icon FROM categories WHERE kind = ? ORDER BY sort_order, name',
    [kind],
  );
}
