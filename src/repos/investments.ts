import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';
import { getAccount, listAccounts, type Account, type InvestmentKind } from './accounts';
import { annualReturn } from '../wealth/calc';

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
  /** Rendimiento al año en puntos base (1000 = 10 %); null si aún es pronto o no hay valor anotado. */
  annualBp: number | null;
  /** Fecha del último valor anotado; null si nunca se ha anotado. */
  valuedOn: string | null;
}

/** Ganancia en puntos base, redondeada; null si no hay base para calcularla. */
export function gainBasisPoints(gain: Cents, contributed: Cents): number | null {
  return contributed > 0 ? Math.round((gain * 10_000) / contributed) : null;
}

/** Un movimiento de la cuenta de inversión: positivo si metiste dinero, negativo si lo sacaste. */
export interface InvestmentMove {
  date: string;
  amount: Cents;
  createdAt: string;
}

/** ¿El movimiento pasó después de anotar el valor? Con la misma hora exacta (el reloj no avanzó) cuenta como después. */
const after = (m: InvestmentMove, v: InvestmentValue) => m.date > v.date || (m.date === v.date && m.createdAt >= v.createdAt);

/**
 * Lo aportado y lo que valía una inversión al cierre de `date`.
 * Aportado = saldo inicial + movimientos hasta ese día. El saldo inicial cuenta siempre: es lo que ya tenías
 * antes de anotarlo en la app.
 * Valor = último valor anotado hasta ese día + lo que entró o salió después de anotarlo; sin valor, lo aportado.
 */
export function valueAsOf(
  account: Pick<Account, 'openingBalance'>,
  moves: InvestmentMove[],
  values: InvestmentValue[],
  date: string,
): { contributed: Cents; value: Cents; last: InvestmentValue | null } {
  const upTo = moves.filter((m) => m.date <= date);
  const contributed = account.openingBalance + upTo.reduce((s, m) => s + m.amount, 0);
  let last: InvestmentValue | null = null;
  for (const v of values) {
    if (v.date > date) continue;
    if (!last || v.date > last.date || (v.date === last.date && v.createdAt > last.createdAt)) last = v;
  }
  if (!last) return { contributed, value: contributed, last: null };
  const movedAfter = upTo.filter((m) => after(m, last!)).reduce((s, m) => s + m.amount, 0);
  return { contributed, value: last.value + movedAfter, last };
}

/** Arma los números de hoy de una inversión con sus movimientos y valores anotados. */
export function summarizeInvestment(account: Account, moves: InvestmentMove[], values: InvestmentValue[], today: string): Investment {
  // Hasta el fin de los tiempos: un movimiento con fecha futura ya cuenta en el saldo, y así cuadra con Mis cuentas.
  const { contributed, value, last } = valueAsOf(account, moves, values, '9999-12-31');
  const gain = value - contributed;
  const flows = [{ date: account.openedOn, amount: account.openingBalance }, ...moves];
  return {
    account,
    kind: account.investmentKind ?? 'otra',
    contributed,
    value,
    gain,
    gainBp: gainBasisPoints(gain, contributed),
    // Sin un valor anotado no hay ganancia que medir; en la Afore tampoco (ver measuresGain).
    annualBp: last && measuresGain(account.investmentKind ?? 'otra') ? annualReturn(flows, value, today) : null,
    valuedOn: last?.date ?? null,
  };
}

/**
 * ¿Se puede sacar sin castigo? El PPR y la Afore son para el retiro: sacar el PPR antes de los 65 años (salvo
 * invalidez) hace que pagues impuestos sobre lo que sacas, y la Afore se usa al pensionarte. Las demás se pueden
 * sacar, aunque algunas tardan o cambian de valor.
 */
export const isLocked = (kind: InvestmentKind) => kind === 'ppr' || kind === 'afore';

/** En la Afore el saldo crece con lo del patrón y el gobierno, no solo con rendimientos: no se mide ganancia. */
export const measuresGain = (kind: InvestmentKind) => kind !== 'afore';

/** Columnas de investment_values con los nombres que usa la app. */
const valueCols = 'id, account_id AS accountId, date, value, created_at AS createdAt';

/** Valores anotados de una inversión, del más nuevo al más viejo. */
export async function listValues(db: Db, accountId: string): Promise<InvestmentValue[]> {
  return db.query<InvestmentValue>(
    `SELECT ${valueCols} FROM investment_values WHERE account_id = ? ORDER BY date DESC, created_at DESC`,
    [accountId],
  );
}

/** Movimientos de una cuenta de inversión, del más viejo al más nuevo. */
export function listMoves(db: Db, accountId: string): Promise<InvestmentMove[]> {
  return db.query<InvestmentMove>(
    'SELECT date, amount, created_at AS createdAt FROM transactions WHERE account_id = ? ORDER BY date, created_at',
    [accountId],
  );
}

/** Una inversión con sus números, o undefined si la cuenta no existe o no es inversión. */
export async function getInvestment(db: Db, accountId: string, today: string): Promise<Investment | undefined> {
  const account = await getAccount(db, accountId);
  if (!account || account.type !== 'investment') return undefined;
  return summarizeInvestment(account, await listMoves(db, accountId), await listValues(db, accountId), today);
}

/** Todas las inversiones activas con sus números, en el orden de Mis cuentas. */
export async function listInvestments(db: Db, today: string): Promise<Investment[]> {
  const out: Investment[] = [];
  for (const a of await listAccounts(db)) {
    if (a.type !== 'investment') continue;
    out.push(summarizeInvestment(a, await listMoves(db, a.id), await listValues(db, a.id), today));
  }
  return out;
}

/** Suma de todas las inversiones: aportado, valor y ganancia. */
export function investmentTotals(list: Investment[]) {
  const value = list.reduce((s, i) => s + i.value, 0);
  // La ganancia solo se mide donde tiene sentido (no en la Afore).
  const measured = list.filter((i) => measuresGain(i.kind));
  const contributed = measured.reduce((s, i) => s + i.contributed, 0);
  const gain = measured.reduce((s, i) => s + i.value, 0) - contributed;
  return { contributed, value, gain, gainBp: gainBasisPoints(gain, contributed) };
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
