/**
 * Dinero siempre en centavos (enteros). Nunca se guardan decimales para evitar
 * errores de redondeo como 0.1 + 0.2 = 0.30000000000000004.
 */
export type Cents = number;

/**
 * Convierte lo que escribe la persona ("1,234.50", "$85", "85.5") a centavos.
 * Devuelve null si el texto no es un importe válido.
 */
export function parseAmount(input: string): Cents | null {
  const clean = input.trim().replace(/[$\s]/g, '').replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  const [whole = '0', frac = ''] = clean.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * Formatea centavos como moneda local, por defecto pesos mexicanos.
 * Los centavos solo se muestran cuando los hay: 15000 → "$150", 796450 → "$7,964.50".
 * Así se lee más fácil sin redondear nada (las sumas siguen cuadrando al centavo).
 */
export function formatMoney(cents: Cents, currency = 'MXN', locale = 'es-MX'): string {
  const fractionDigits = cents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(cents / 100);
}
