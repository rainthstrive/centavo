export function listCategories(db, kind) {
    return db.query('SELECT id, name, kind, icon FROM categories WHERE kind = ? ORDER BY sort_order, name', [kind]);
}
