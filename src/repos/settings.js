export async function getSetting(db, key) {
    const [row] = await db.query('SELECT value FROM settings WHERE key = ?', [key]);
    return row?.value ?? null;
}
export async function setSetting(db, key, value) {
    await db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);
}
