import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';
import { getAccount, listAccounts, type Account, type InvestmentKind } from './accounts';

/**
 * Inversiones: CETES, fondos, acciones, PPR u otra.
 *
 * Una inversión es una cuenta de tipo 'investment'. Su saldo normal (saldo inicial + movimientos) es
 * **lo que has aportado**: el dinero entra y sale con "Pasar dinero". Lo que **vale hoy** lo anota la
 * persona a mano cuando ve su estado de cuenta, porque la app no se conecta a ningún banco ni casa de bolsa.
 *
 * Valor de hoy = último valor anotado + lo que entró o salió después de anotarlo.
 * Si nunca se ha anotado un valor, vale lo mismo que lo aportado (ganancia cero).
 */

/** Un valor anotado a mano: "el 10 de diciembre mis CETES valían $10,250". */
export interface InvestmentValue {
  id: string;
  accountId: string;
  date: string;
  value: Cents;
  createdAt: string;
}

/** Una inversión con sus números del día. */
export interface Investment {
  account: Account;
  kind: InvestmentKind;
  /** Lo que has puesto menos lo que has sacado. */
  contributed: Cents;
  /** Lo que vale hoy, según el último valor anotado. */
  value: Cents;
  /** value − contributed. Negativo si va perdiendo. */
  gain: Cents;
  /** Ganancia en puntos base (100 = 1 %) sobre lo aportado; null si no hay nada aportado. */
  gainBp: number | null;
  /** Fecha del último valor anotado; null si nunca se ha anotado. */
  valuedOn: string | null;
}

/** Ganancia en puntos base, redondeada; null si no hay base para calcularla. */
export function gainBasisPoints(gain: Cents, contributed: Cents): number | null {
  return contributed > 0 ? Math.round((gain * 10_000) / contributed) : null;
}

/** Arma los números de una inversión con su último valor y lo que se movió después de anotarlo. */
export function summarizeInvestment(account: Account, last: InvestmentValue | null, movedAfter: Cents): Investment {
  const contributed = account.balance;
  const value = last ? last.value + movedAfter : contributed;
  const gain = value - contributed;
  return {
    account,
    kind: account.investmentKind ?? 'otra',
    contributed,
    value,
    gain,
    gainBp: gainBasisPoints(gain, contributed),
    valuedOn: last?.date ?? null,
  };
}

/** Columnas de investment_values con los nombres que usa la app. */
const valueCols = 'id, account_id AS accountId, date, value, created_at AS createdAt';

/** Valores anotados de una inversión, del más nuevo al más viejo. */
export async function listValues(db: Db, accountId: string): Promise<InvestmentValue[]> {
  return db.query<InvestmentValue>(
    `SELECT ${valueCols} FROM investment_values WHERE account_id = ? ORDER BY date DESC, created_at DESC`,
    [accountId],
  );
}

/**
 * Lo que entró o salió de la cuenta después de anotar el valor. Un movimiento del mismo día cuenta
 * solo si se registró después del valor (por ejemplo, anotas cuánto vale y luego pasas más dinero).
 * Con la misma hora exacta (el reloj no avanzó) se cuenta como posterior.
 */
async function movedAfter(db: Db, accountId: string, v: InvestmentValue): Promise<Cents> {
  const [row] = await db.query<{ net: number | null }>(
    `SELECT SUM(amount) AS net FROM transactions
      WHERE account_id = ? AND (date > ? OR (date = ? AND created_at >= ?))`,
    [accountId, v.date, v.date, v.createdAt],
  );
  return row?.net ?? 0;
}

/** Una inversión con sus números, o undefined si la cuenta no existe o no es inversión. */
export async function getInvestment(db: Db, accountId: string): Promise<Investment | undefined> {
  const account = await getAccount(db, accountId);
  if (!account || account.type !== 'investment') return undefined;
  const [last] = await listValues(db, accountId);
  return summarizeInvestment(account, last ?? null, last ? await movedAfter(db, accountId, last) : 0);
}

/** Todas las inversiones activas con sus números, en el orden de Mis cuentas. */
export async function listInvestments(db: Db): Promise<Investment[]> {
  const out: Investment[] = [];
  for (const a of await listAccounts(db)) {
    if (a.type !== 'investment') continue;
    const [last] = await listValues(db, a.id);
    out.push(summarizeInvestment(a, last ?? null, last ? await movedAfter(db, a.id, last) : 0));
  }
  return out;
}

/** Suma de todas las inversiones: aportado, valor y ganancia. */
export function investmentTotals(list: Investment[]) {
  const contributed = list.reduce((s, i) => s + i.contributed, 0);
  const value = list.reduce((s, i) => s + i.value, 0);
  return { contributed, value, gain: value - contributed, gainBp: gainBasisPoints(value - contributed, contributed) };
}

/**
 * Anota cuánto vale hoy una inversión. Si ya había un valor ese mismo día, lo reemplaza.
 * Devuelve el valor anterior de ese día (para deshacer) o null.
 */
export async function setValue(
  db: Db,
  accountId: string,
  date: string,
  value: Cents,
  now = new Date(),
): Promise<{ id: string; replaced: InvestmentValue | null }> {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Escribe cuánto vale, en cero o más');
  const account = await getAccount(db, accountId);
  if (!account || account.type !== 'investment') throw new Error('No es una inversión');
  const [replaced] = await db.query<InvestmentValue>(
    `SELECT ${valueCols} FROM investment_values WHERE account_id = ? AND date = ?`,
    [accountId, date],
  );
  const id = newId();
  await db.transaction(async () => {
    await db.run('DELETE FROM investment_values WHERE account_id = ? AND date = ?', [accountId, date]);
    await db.run('INSERT INTO investment_values (id, account_id, date, value, created_at) VALUES (?, ?, ?, ?, ?)', [
      id,
      accountId,
      date,
      value,
      now.toISOString(),
    ]);
  });
  return { id, replaced: replaced ?? null };
}

/** Borra un valor anotado y devuelve cómo era, para poder deshacer. */
export async function removeValue(db: Db, id: string): Promise<InvestmentValue | undefined> {
  const [row] = await db.query<InvestmentValue>(`SELECT ${valueCols} FROM investment_values WHERE id = ?`, [id]);
  if (row) await db.run('DELETE FROM investment_values WHERE id = ?', [id]);
  return row;
}

/** Vuelve a poner un valor borrado (deshacer). */
export async function restoreValue(db: Db, v: InvestmentValue): Promise<void> {
  await db.run('INSERT INTO investment_values (id, account_id, date, value, created_at) VALUES (?, ?, ?, ?, ?)', [
    v.id,
    v.accountId,
    v.date,
    v.value,
    v.createdAt,
  ]);
}
