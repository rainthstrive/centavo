import type { Db } from '../db/types';
import type { Cents } from '../money/money';
import { addAccount, listAccounts, updateAccount } from './accounts';
import { getSetting, setSetting } from './settings';
import { setTool } from './tools';

/**
 * Bienvenida (primer uso guiado), corta a propósito para no abrumar:
 * 1) para qué quieres usar Centavo (enciende las herramientas que hacen falta), 2) cuánto efectivo traes hoy,
 * 3) tu primera meta, solo si elegiste ahorrar. Banco, tarjetas y sueldo se piden después, en «Para hoy».
 * El paso actual se guarda para retomarlo si se cierra la app a la mitad.
 */

/** Guarda en qué paso va la bienvenida: '1', '2', '3' o 'done'. */
export const ONBOARDING_KEY = 'onboarding';
/** Paso en que va la bienvenida, o 'done' si ya terminó o se saltó. */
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

/** Guarda el paso actual (o 'done' para no volver a mostrarla). */
export async function setOnboardingStep(db: Db, step: OnboardingStep): Promise<void> {
  await setSetting(db, ONBOARDING_KEY, String(step));
}

/** Para qué quiere usar Centavo la persona (paso 1). Se pueden elegir varias. */
export type Purpose = 'spending' | 'bills' | 'saving' | 'advanced';

/** Dónde se guarda lo que eligió en el paso 1, para saber si toca el paso de la meta al retomar. */
const PURPOSES_KEY = 'onboarding.purposes';

/**
 * Paso 1: guarda para qué la quiere usar y enciende o apaga las herramientas de acuerdo con eso:
 * ahorrar → Mis metas; impuestos e inversiones → Mis impuestos e Inversiones y Afore. Excel siempre apagado.
 * La previsión no se toca: se enciende sola con 2 meses de movimientos.
 */
export async function savePurposeStep(db: Db, purposes: Purpose[]): Promise<void> {
  await db.transaction(async () => {
    await setSetting(db, PURPOSES_KEY, purposes.join(','));
    await setTool(db, 'goals', purposes.includes('saving'));
    await setTool(db, 'taxes', purposes.includes('advanced'));
    await setTool(db, 'investments', purposes.includes('advanced'));
    await setTool(db, 'csv', false);
    await setOnboardingStep(db, 2);
  });
}

/** Lo que eligió en el paso 1 (vacío si no ha llegado ahí o lo saltó). */
export async function savedPurposes(db: Db): Promise<Purpose[]> {
  const saved = await getSetting(db, PURPOSES_KEY);
  return saved ? (saved.split(',') as Purpose[]) : [];
}

/**
 * Paso 2: el efectivo de hoy va en la cuenta Efectivo que ya existe. Después sigue la meta si eligió ahorrar;
 * si no, la bienvenida termina.
 */
export async function saveCashStep(db: Db, cash: Cents, now = new Date()): Promise<void> {
  await db.transaction(async () => {
    const account = (await listAccounts(db)).find((x) => x.type === 'cash');
    if (account) await updateAccount(db, account.id, { name: account.name, type: 'cash', openingBalance: cash });
    else await addAccount(db, { name: 'Efectivo', type: 'cash', openingBalance: cash }, now);
    await setOnboardingStep(db, (await savedPurposes(db)).includes('saving') ? 3 : 'done');
  });
}

/** Ajuste para no volver a sugerir agregar banco, tarjeta o sueldo después de que la persona dijo que no. */
export const SETUP_HINT_KEY = 'hint.setup';

/**
 * ¿Sugerir en «Para hoy» agregar banco, tarjeta o sueldo? Solo después de anotar 3 gastos (ya le agarró la onda),
 * si todavía solo tiene la cuenta de efectivo, ningún pago o ingreso fijo, y no dijo «No, gracias».
 */
export async function shouldSuggestSetup(db: Db): Promise<boolean> {
  if ((await getSetting(db, SETUP_HINT_KEY)) === 'dismissed') return false;
  const [row] = await db.query<{ expenses: number; accounts: number; recurring: number }>(
    `SELECT (SELECT COUNT(*) FROM transactions t JOIN categories c ON c.id = t.category_id WHERE c.kind = 'expense') AS expenses,
            (SELECT COUNT(*) FROM accounts WHERE archived = 0) AS accounts,
            (SELECT COUNT(*) FROM recurring) AS recurring`,
  );
  return !!row && row.expenses >= 3 && row.accounts <= 1 && row.recurring === 0;
}

/** «No, gracias»: no volver a sugerir agregar banco, tarjeta o sueldo. */
export async function dismissSetupHint(db: Db): Promise<void> {
  await setSetting(db, SETUP_HINT_KEY, 'dismissed');
}
