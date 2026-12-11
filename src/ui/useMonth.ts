/** Mes actual como 'YYYY-MM' y fecha de hoy como 'YYYY-MM-DD', en la hora local del teléfono. */
export function today(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Mes actual como 'YYYY-MM'. */
export function currentMonth(now = new Date()): string {
  return today(now).slice(0, 7);
}
