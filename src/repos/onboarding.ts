import type { Db } from '../db/types';
import type { Cents } from '../money/money';
import type { Frequency } from '../recurring/dates';
import { addAccount, listAccounts, updateAccount } from './accounts';
import { listCategories } from './categories';
import { addRecurring } from './recurring';
import { getSetting, setSetting } from './settings';

/** Guarda en qué paso va la bienvenida: '1', '2', '3' o 'done'. */
export const ONBOARDING_KEY = 'onboarding';
export type OnboardingStep = 1 | 2 | 3 | 'done';

/**
 * ¿Mostrar la bienvenida? Solo a quien empieza de cero. Si ya hay datos (por ejemplo, se recuperó
 * un respaldo o se usó una versión anterior), se da por hecha y no vuelve a salir.
 */
export async function onboardingStep(db: Db): Promise<OnboardingStep> {
  const saved = await getSetting(db, ONBOARDING_KEY);
  if (saved === 'done') return 'done';
  if (saved === '1' || saved === '2' || saved === '3') return Number(saved) as 1 | 2 | 3;
  const [row] = await db.query<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM transactions) + (SELECT COUNT(*) FROM goals) + (SELECT COUNT(*) FROM bills)
          + (SELECT COUNT(*) FROM recurring) + (SELECT COUNT(*) FROM accounts) - 1 AS n`,
  );
  if ((row?.n ?? 0) > 0) {
    await setSetting(db, ONBOARDING_KEY, 'done');
    return 'done';
  }
  return 1;
}

export async function setOnboardingStep(db: Db, step: OnboardingStep): Promise<void> {
  await setSetting(db, ONBOARDING_KEY, String(step));
}

export interface AccountsAnswers {
  /** Efectivo que trae hoy. */
  cash: Cents;
  bank?: { name: string; balance: Cents };
  card?: { name: string; owed: Cents; statementDay: number | null; paymentDay: number | null };
}

/** Paso 1: el efectivo de hoy va en la cuenta Efectivo que ya existe; banco y tarjeta se crean. */
export async function saveAccountsStep(db: Db, a: AccountsAnswers, now = new Date()): Promise<void> {
  await db.transaction(async () => {
    const cash = (await listAccounts(db)).find((x) => x.type === 'cash');
    if (cash) await updateAccount(db, cash.id, { name: cash.name, type: 'cash', openingBalance: a.cash });
    else await addAccount(db, { name: 'Efectivo', type: 'cash', openingBalance: a.cash }, now);
    if (a.bank) await addAccount(db, { name: a.bank.name || 'Banco', type: 'debit', openingBalance: a.bank.balance }, now);
    if (a.card) {
      await addAccount(
        db,
        {
          name: a.card.name || 'Tarjeta de crédito',
          type: 'credit',
          openingBalance: -a.card.owed,
          statementDay: a.card.statementDay,
          paymentDay: a.card.paymentDay,
        },
        now,
      );
    }
    await setOnboardingStep(db, 2);
  });
}

export interface SalaryAnswers {
  amount: Cents;
  frequency: Frequency;
  day: number;
  accountId: string;
}

/** Paso 2: el sueldo queda como ingreso fijo, para que se anote solo. */
export async function saveSalaryStep(db: Db, s: SalaryAnswers, today: string, now = new Date()): Promise<void> {
  await db.transaction(async () => {
    const sueldo = (await listCategories(db, 'income')).find((c) => c.name === 'Sueldo') ?? (await listCategories(db, 'income'))[0];
    if (!sueldo) throw new Error('Falta la categoría de ingresos');
    await addRecurring(
      db,
      { kind: 'income', name: 'Sueldo', amount: s.amount, accountId: s.accountId, categoryId: sueldo.id, frequency: s.frequency, day: s.day },
      today,
      now,
    );
    await setOnboardingStep(db, 3);
  });
}
