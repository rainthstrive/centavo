import type { SplitRow } from './split';

/**
 * Lo que la persona llevaba escrito en Gasté o Me llegó dinero cuando salió a crear una categoría, para encontrarlo
 * igual al regresar. Vive solo en memoria y se usa una vez.
 */
export interface MovementDraft {
  kind: 'expense' | 'income';
  amountText: string;
  /** null si todavía no elige; al crear una categoría nueva queda elegida. */
  categoryId: string | null;
  accountId: string | null;
  when: When;
  date: string;
  payee: string;
  tag: string;
  msiMonths: number | null;
  splitRows: SplitRow[];
  showMore: boolean;
}

/** Qué día fue: hoy, ayer u otro que se elige en el calendario. */
export type When = 'today' | 'yesterday' | 'other';

let draft: MovementDraft | null = null;

/** Guarda lo escrito antes de salir de la pantalla. */
export function keepDraft(d: MovementDraft): void {
  draft = d;
}

/** Deja elegida la categoría recién creada. */
export function pickInDraft(categoryId: string): void {
  if (draft) draft = { ...draft, categoryId };
}

/** Lo guardado para ese tipo de movimiento, sin quitarlo; null si no hay. */
export function peekDraft(kind: MovementDraft['kind']): MovementDraft | null {
  return draft?.kind === kind ? draft : null;
}

/** Olvida lo guardado: ya se usó o la persona se fue a otro lado. */
export function clearDraft(): void {
  draft = null;
}
