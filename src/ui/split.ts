import { formatMoney, parseAmount, type Cents } from '../money/money';

/**
 * Lógica del formulario "dividir un gasto". La persona elige una categoría principal y agrega partes
 * de otras categorías; a la principal le queda el resto. Separado de la pantalla para probarlo solo.
 */

/** Una parte como la escribe la persona: categoría elegida (o vacía) y cantidad en texto. */
export interface SplitRow {
  categoryId: string;
  amountText: string;
}

/** Resultado de revisar el formulario de dividir: lo que se guardaría y cuánto le queda a la categoría principal. */
export interface SplitCheck {
  /** Partes listas para guardar (la principal primero), o null si algo falta. */
  parts: { categoryId: string; amount: Cents }[] | null;
  /** Lo que le queda a la categoría principal. */
  rest: Cents;
  /** Error por renglón (mismo orden que `rows`); undefined si ese renglón está bien. */
  rowErrors: (string | undefined)[];
  /** Error general, por ejemplo si las partes suman más que el total. */
  error: string | null;
}

/**
 * Revisa las partes contra el total (centavos) y calcula lo que le queda a la categoría principal.
 * `money` escribe las cantidades del mensaje de error; al editar se pasa `showMoney` para respetar lo oculto.
 */
export function checkSplit(total: Cents | null, mainCategoryId: string | null, rows: SplitRow[], money = (c: Cents) => formatMoney(c)): SplitCheck {
  const amounts = rows.map((r) => parseAmount(r.amountText));
  const rowErrors = rows.map((r, i) =>
    !r.categoryId ? 'Elige en qué fue' : !amounts[i] ? 'Escribe cuánto fue de esto' : undefined,
  );
  const used = amounts.reduce<number>((s, a) => s + (a ?? 0), 0);
  const rest = (total ?? 0) - used;
  let error: string | null = null;
  if (total && rest <= 0) error = `Las partes suman ${money(used)}, y el gasto es de ${money(total)}. Deben sumar menos.`;
  const ok = total && mainCategoryId && !error && rowErrors.every((e) => !e);
  return {
    parts: ok ? [{ categoryId: mainCategoryId, amount: rest }, ...rows.map((r, i) => ({ categoryId: r.categoryId, amount: amounts[i]! }))] : null,
    rest,
    rowErrors,
    error,
  };
}
