import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';

/**
 * Cuentas: efectivo, débito (banco), tarjeta de crédito, inversión y préstamo.
 * En una inversión el saldo es lo que has aportado; lo que vale hoy se anota aparte (ver investments.ts).
 * El saldo nunca se guarda: se calcula como saldo inicial + suma de movimientos, así no se descuadra.
 */

/** Tipos de cuenta. `credit` y `loan` son deudas: su saldo negativo es lo que se debe. */
export type AccountType = 'cash' | 'debit' | 'credit' | 'investment' | 'loan';

/**
 * Qué clase de inversión es. Todas se calculan igual; cambia el icono, el texto y si se puede sacar (PPR y Afore
 * son para el retiro). En la Afore el saldo crece también con lo que ponen tu patrón y el gobierno, por eso ahí
 * no se habla de ganancia: lo aportado es solo lo voluntario.
 */
export type InvestmentKind = 'cetes' | 'fondo' | 'acciones' | 'ppr' | 'afore' | 'otra';
/** Todas las clases de inversión, en el orden en que se ofrecen al agregar una. */
export const INVESTMENT_KINDS: InvestmentKind[] = ['cetes', 'fondo', 'acciones', 'ppr', 'afore', 'otra'];

/** Una cuenta con su saldo de hoy, en centavos. */
export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  openingBalance: Cents;
  balance: Cents;
  archived: boolean;
  /** Solo tarjetas de crédito. */
  statementDay: number | null;
  paymentDay: number | null;
  creditLimit: Cents | null;
  /** Solo inversiones. */
  investmentKind: InvestmentKind | null;
  /** Desde cuándo existe el saldo inicial: el que escribió la persona o, si no, el día en que se agregó la cuenta. */
  openedOn: string;
}

/** Consulta base de cuentas: suma los movimientos de cada una para obtener su saldo de hoy. */
const select = `SELECT a.id, a.name, a.type, a.currency, a.opening_balance AS openingBalance, a.archived,
                       a.statement_day AS statementDay, a.payment_due_day AS paymentDay, a.credit_limit AS creditLimit,
                       a.investment_kind AS investmentKind,
                       COALESCE(a.opened_on, substr(a.created_at, 1, 10)) AS openedOn,
                       a.opening_balance + COALESCE(SUM(t.amount), 0) AS balance
                  FROM accounts a
                  LEFT JOIN transactions t ON t.account_id = a.id`;

/** SQLite guarda los sí/no como 0 y 1; aquí se convierten a true/false. */
const toAccount = (r: Account): Account => ({ ...r, archived: Boolean(r.archived) });

/** Cuentas activas con su saldo: saldo inicial más la suma de sus movimientos. */
export async function listAccounts(db: Db): Promise<Account[]> {
  const rows = await db.query<Account>(`${select} WHERE a.archived = 0 GROUP BY a.id ORDER BY a.created_at, a.rowid`);
  return rows.map(toAccount);
}

/**
 * ¿Es dinero que puedes gastar hoy? Solo efectivo y banco. Las tarjetas y préstamos son deuda,
 * y las inversiones son ahorro: se cuentan aparte para que la predicción no las trate como efectivo.
 */
export const isSpendable = (a: Pick<Account, 'type'>) => a.type === 'cash' || a.type === 'debit';

/** Lo que tienes para gastar: efectivo y banco (sin tarjetas, préstamos ni inversiones). */
export function ownMoney(accounts: Account[]): Cents {
  return accounts.filter(isSpendable).reduce((sum, a) => sum + a.balance, 0);
}

/** Una cuenta por id, incluso si está archivada; undefined si no existe. */
export async function getAccount(db: Db, id: string): Promise<Account | undefined> {
  const [row] = await db.query<Account>(`${select} WHERE a.id = ? GROUP BY a.id`, [id]);
  return row && toAccount(row);
}

/** Para qué se elige una cuenta: pagar, recibir, o de dónde sale y a dónde llega al pasar dinero. */
export type AccountUse = 'expense' | 'income' | 'transferFrom' | 'transferTo';

/** Qué movimientos cuentan para cada uso. Son textos fijos: aquí nunca entra algo escrito por la persona. */
const useWhere: Record<AccountUse, string> = {
  expense: 'transfer_id IS NULL AND amount < 0',
  income: 'transfer_id IS NULL AND amount > 0',
  transferFrom: 'transfer_id IS NOT NULL AND amount < 0',
  transferTo: 'transfer_id IS NOT NULL AND amount > 0',
};

/**
 * Cuántas veces se usó cada cuenta para `use` en los 90 días antes de `today` ('YYYY-MM-DD'), para ofrecer primero las
 * más usadas. Las que no se usaron no vienen en el resultado.
 */
export async function accountUsage(db: Db, use: AccountUse, today: string): Promise<Map<string, number>> {
  const rows = await db.query<{ id: string; n: number }>(
    `SELECT account_id AS id, COUNT(*) AS n FROM transactions
      WHERE date >= date(?, '-90 days') AND ${useWhere[use]} GROUP BY account_id`,
    [today],
  );
  return new Map(rows.map((r) => [r.id, r.n]));
}

/** Lo que la persona escribe al crear o editar una cuenta. */
export interface AccountInput {
  name: string;
  type: AccountType;
  /** Saldo con el que empieza. En tarjetas de crédito, lo que se debe va en negativo. */
  openingBalance: Cents;
  statementDay?: number | null;
  paymentDay?: number | null;
  creditLimit?: Cents | null;
  /** Solo inversiones; si falta se guarda como 'otra'. */
  investmentKind?: InvestmentKind | null;
  /** Desde cuándo tienes el saldo inicial ('YYYY-MM-DD'); null o ausente = el día en que se agrega. */
  openedOn?: string | null;
}

/** Revisa los datos antes de guardar; lanza un error con un mensaje para la persona. */
function check(a: AccountInput) {
  if (!a.name.trim()) throw new Error('La cuenta necesita un nombre');
  if (!Number.isSafeInteger(a.openingBalance)) throw new Error('Saldo inválido');
  for (const d of [a.statementDay, a.paymentDay]) {
    if (d != null && (!Number.isInteger(d) || d < 1 || d > 31)) throw new Error('Día inválido');
  }
  if (a.creditLimit != null && (!Number.isSafeInteger(a.creditLimit) || a.creditLimit < 0)) throw new Error('Límite inválido');
  if (a.investmentKind != null && !INVESTMENT_KINDS.includes(a.investmentKind)) throw new Error('Tipo de inversión inválido');
  if (a.openedOn != null && !/^\d{4}-\d{2}-\d{2}$/.test(a.openedOn)) throw new Error('Fecha inválida');
}

/** La clase de inversión solo se guarda en inversiones. */
const kindField = (a: AccountInput) => (a.type === 'investment' ? a.investmentKind ?? 'otra' : null);

/** Los datos de tarjeta solo se guardan en tarjetas de crédito. */
const cardFields = (a: AccountInput) =>
  a.type === 'credit' ? [a.statementDay ?? null, a.paymentDay ?? null, a.creditLimit ?? null] : [null, null, null];

/** Crea una cuenta y devuelve su id. Los datos de tarjeta solo se guardan si es tarjeta de crédito. */
export async function addAccount(db: Db, a: AccountInput, now = new Date()): Promise<string> {
  check(a);
  const id = newId();
  await db.run(
    `INSERT INTO accounts (id, name, type, currency, opening_balance, statement_day, payment_due_day, credit_limit, investment_kind, opened_on, created_at)
     VALUES (?, ?, ?, 'MXN', ?, ?, ?, ?, ?, ?, ?)`,
    [id, a.name.trim(), a.type, a.openingBalance, ...cardFields(a), kindField(a), a.openedOn ?? null, now.toISOString()],
  );
  return id;
}

/** Cambia nombre, tipo, saldo inicial o datos de tarjeta. Los movimientos no se tocan. Sin `openedOn` se deja la fecha que tenía. */
export async function updateAccount(db: Db, id: string, a: AccountInput): Promise<void> {
  check(a);
  await db.run(
    `UPDATE accounts SET name = ?, type = ?, opening_balance = ?, statement_day = ?, payment_due_day = ?, credit_limit = ?,
            investment_kind = ?, opened_on = COALESCE(?, opened_on) WHERE id = ?`,
    [a.name.trim(), a.type, a.openingBalance, ...cardFields(a), kindField(a), a.openedOn ?? null, id],
  );
}

/** Oculta la cuenta sin borrar sus movimientos. Siempre debe quedar al menos una cuenta activa. */
export async function archiveAccount(db: Db, id: string): Promise<void> {
  const [row] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM accounts WHERE archived = 0 AND id <> ?', [id]);
  if ((row?.n ?? 0) === 0) throw new Error('Debe quedar al menos una cuenta');
  await db.run('UPDATE accounts SET archived = 1 WHERE id = ?', [id]);
}

/** Deshace `archiveAccount`. */
export async function restoreAccount(db: Db, id: string): Promise<void> {
  await db.run('UPDATE accounts SET archived = 0 WHERE id = ?', [id]);
}
