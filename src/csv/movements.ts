import type { Db } from '../db/types';
import { newId } from '../db/id';
import type { Cents } from '../money/money';
import { listAccounts } from '../repos/accounts';
import { listCategories, type Category } from '../repos/categories';
import { parseCsv, toCsv } from './csv';

/**
 * Exportar movimientos a CSV (para Excel) e importar estados de cuenta del banco.
 * Importar va en dos pasos: `planImport` revisa el archivo y dice qué agregaría sin tocar la base, y
 * `applyImport` lo guarda todo junto. `undoImport` lo quita si la persona se arrepiente.
 */

/** Máximo de filas por archivo. */
export const MAX_IMPORT_ROWS = 5000;

/** Columnas del CSV que exporta Centavo (y que también sabe importar). */
const HEADERS = ['Fecha', 'Tipo', 'Importe', 'Categoría', 'Cuenta', 'Descripción', 'Etiqueta'];

/** Todos los movimientos, del más viejo al más nuevo. Importe con signo: gastos en negativo. */
export async function exportMovementsCsv(db: Db): Promise<{ text: string; count: number }> {
  const rows = await db.query<{ date: string; amount: number; category: string | null; account: string; payee: string | null; note: string | null; tag: string | null; transfer_id: string | null }>(
    `SELECT t.date, t.amount, c.name AS category, a.name AS account, t.payee, t.note, t.tag, t.transfer_id
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       LEFT JOIN categories c ON c.id = t.category_id
      ORDER BY t.date, t.created_at, t.rowid`,
  );
  const body = rows.map((r) => [
    r.date,
    r.transfer_id ? 'Transferencia' : r.amount < 0 ? 'Gasto' : 'Ingreso',
    r.amount / 100,
    r.category ?? '',
    r.account,
    r.payee ?? r.note ?? '',
    r.tag ?? '',
  ]);
  return { text: toCsv([HEADERS, ...body]), count: rows.length };
}

/** Nombre del archivo, por ejemplo 'centavo-movimientos-2026-12-11.csv'. */
export function movementsFileName(now = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `centavo-movimientos-${d}.csv`;
}

// ---------- Importar ----------

/** Normaliza un encabezado para compararlo: minúsculas, sin acentos ni espacios de sobra. */
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Nombres con que los bancos y hojas de cálculo suelen llamar a cada columna, ya normalizados con `norm`. */
const COLUMN_NAMES: Record<'date' | 'description' | 'amount' | 'charge' | 'credit' | 'category' | 'type' | 'account' | 'tag', string[]> = {
  date: ['fecha', 'fecha operacion', 'fecha de operacion', 'fecha movimiento', 'dia', 'date'],
  description: ['descripcion', 'concepto', 'detalle', 'comercio', 'establecimiento', 'nota', 'referencia', 'description'],
  amount: ['importe', 'monto', 'cantidad', 'amount'],
  charge: ['cargo', 'cargos', 'retiro', 'retiros', 'debito', 'debitos'],
  credit: ['abono', 'abonos', 'deposito', 'depositos', 'credito', 'creditos'],
  category: ['categoria'],
  type: ['tipo'],
  account: ['cuenta'],
  tag: ['etiqueta', 'etiquetas'],
};

/** En qué número de columna está cada dato que se reconoció. */
type Columns = Partial<Record<keyof typeof COLUMN_NAMES, number>>;

/**
 * Busca en el encabezado las columnas conocidas (fecha, importe, cargo, abono, descripción…),
 * con los nombres que usan los bancos mexicanos.
 */
function findColumns(header: string[]): Columns {
  const cols: Columns = {};
  header.forEach((h, i) => {
    const n = norm(h);
    for (const [key, names] of Object.entries(COLUMN_NAMES) as [keyof Columns, string[]][]) {
      if (cols[key] === undefined && names.includes(n)) cols[key] = i;
    }
  });
  return cols;
}

/** Meses abreviados, para fechas como '05-dic-2026' que usan algunos bancos. */
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** 2026-12-01, 01/12/2026, 1-12-26, 01/dic/2026. En México el día va primero. */
export function parseDate(input: string): string | null {
  const s = norm(input.replace(/[/.-]/g, ' '));
  let y: number, m: number, d: number;
  let match = /^(\d{4}) (\d{1,2}) (\d{1,2})/.exec(s);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^(\d{1,2}) (\d{1,2}) (\d{2,4})\b/.exec(s))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^(\d{1,2}) ([a-z]{3})[a-z]* (\d{2,4})\b/.exec(s))) {
    const idx = MONTHS.indexOf(match[2]!);
    if (idx < 0) return null;
    [d, m, y] = [Number(match[1]), idx + 1, Number(match[3])];
  } else return null;
  if (y < 100) y += 2000;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** "$1,234.50", "-45", "(300.00)", "1234.5 MXN". Vacío es null; texto que no es cantidad, NaN. */
export function parseSignedAmount(input: string): Cents | null | typeof NaN {
  let s = input.trim().replace(/mxn|\$|\s/gi, '');
  if (s === '') return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) s = s.slice(1);
  s = s.replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  const [whole = '0', frac = ''] = s.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return negative ? -cents : cents;
}

/** Una fila del archivo lista para agregarse. */
export interface PlannedRow {
  line: number;
  date: string;
  /** Con signo: negativo es gasto. */
  amount: Cents;
  accountId: string;
  categoryId: string;
  categoryName: string;
  description: string;
  tag: string;
}

/** Qué se haría al importar: filas nuevas, cuántas se saltan y qué líneas tienen problemas. */
export interface ImportPlan {
  rows: PlannedRow[];
  /** Ya estaban en Centavo (misma cuenta, fecha e importe): no se repiten. */
  duplicates: number;
  /** Transferencias: no se importan para no descuadrar dos cuentas. */
  transfers: number;
  problems: { line: number; reason: string }[];
}

/** El archivo no se puede importar (por ejemplo, no tiene columna de fecha o de importe). */
export class CsvImportError extends Error {}

/**
 * Lee un CSV de movimientos (de Centavo o de un banco) y dice qué se agregaría, sin tocar nada todavía.
 * Las filas van a `accountId`, salvo que traigan una columna Cuenta con el nombre de otra cuenta existente.
 */
export async function planImport(db: Db, text: string, accountId: string): Promise<ImportPlan> {
  const table = parseCsv(text);
  if (table.length < 2) throw new CsvImportError('El archivo no tiene movimientos.');
  if (table.length - 1 > MAX_IMPORT_ROWS) throw new CsvImportError(`El archivo tiene más de ${MAX_IMPORT_ROWS} renglones. Divídelo en partes.`);
  const cols = findColumns(table[0]!);
  if (cols.date === undefined) throw new CsvImportError('No encontramos la columna de fecha. Debe llamarse "Fecha".');
  if (cols.amount === undefined && cols.charge === undefined && cols.credit === undefined) {
    throw new CsvImportError('No encontramos la columna del importe. Debe llamarse "Importe", "Monto", o "Cargo" y "Abono".');
  }

  const accounts = await listAccounts(db);
  const accountByName = new Map(accounts.map((a) => [norm(a.name), a.id]));
  const categories = {
    expense: await listCategories(db, 'expense', { includeArchived: true }),
    income: await listCategories(db, 'income', { includeArchived: true }),
  };
  const fallback = (kind: 'expense' | 'income'): Category =>
    categories[kind].find((c) => c.baseName === (kind === 'expense' ? 'Otros gastos' : 'Otros ingresos')) ?? categories[kind].at(-1)!;

  // Lo que ya está, contado por clave, para no repetir movimientos al importar dos veces el mismo archivo.
  const existing = new Map<string, number>();
  for (const r of await db.query<{ account_id: string; date: string; amount: number }>('SELECT account_id, date, amount FROM transactions')) {
    const key = `${r.account_id}|${r.date}|${r.amount}`;
    existing.set(key, (existing.get(key) ?? 0) + 1);
  }

  const plan: ImportPlan = { rows: [], duplicates: 0, transfers: 0, problems: [] };
  const cell = (r: string[], i: number | undefined) => (i === undefined ? '' : (r[i] ?? '').trim());

  table.slice(1).forEach((r, i) => {
    const line = i + 2;
    const type = norm(cell(r, cols.type));
    if (type.startsWith('transfer')) {
      plan.transfers++;
      return;
    }
    const date = parseDate(cell(r, cols.date));
    if (!date) {
      plan.problems.push({ line, reason: 'fecha no válida' });
      return;
    }
    let amount: number | null;
    if (cols.amount !== undefined) {
      amount = parseSignedAmount(cell(r, cols.amount));
    } else {
      const charge = parseSignedAmount(cell(r, cols.charge));
      const credit = parseSignedAmount(cell(r, cols.credit));
      amount = Number.isNaN(charge) || Number.isNaN(credit) ? NaN : charge ? -Math.abs(charge) : credit ? Math.abs(credit) : null;
    }
    if (amount === null || amount === 0) {
      plan.problems.push({ line, reason: 'sin importe' });
      return;
    }
    if (Number.isNaN(amount)) {
      plan.problems.push({ line, reason: 'importe no válido' });
      return;
    }
    // Una columna Tipo manda sobre el signo (hay bancos que ponen todo en positivo).
    if (type.startsWith('gasto') || type.startsWith('cargo')) amount = -Math.abs(amount);
    else if (type.startsWith('ingreso') || type.startsWith('abono')) amount = Math.abs(amount);

    const kind = amount < 0 ? 'expense' : 'income';
    const wanted = norm(cell(r, cols.category));
    const category = (wanted && categories[kind].find((c) => norm(c.name) === wanted)) || fallback(kind);
    const rowAccount = accountByName.get(norm(cell(r, cols.account))) ?? accountId;

    const key = `${rowAccount}|${date}|${amount}`;
    const seen = existing.get(key) ?? 0;
    if (seen > 0) {
      existing.set(key, seen - 1);
      plan.duplicates++;
      return;
    }
    plan.rows.push({
      line,
      date,
      amount,
      accountId: rowAccount,
      categoryId: category.id,
      categoryName: category.name,
      description: cell(r, cols.description).replace(/\s+/g, ' ').slice(0, 200),
      tag: cell(r, cols.tag).replace(/\s+/g, ' ').slice(0, 60),
    });
  });
  return plan;
}

/** Agrega todo en una sola transacción. Devuelve los ids para poder deshacer. */
export async function applyImport(db: Db, rows: PlannedRow[], now = new Date()): Promise<string[]> {
  const ids: string[] = [];
  await db.transaction(async () => {
    for (const r of rows) {
      const id = newId();
      await db.run(
        `INSERT INTO transactions (id, account_id, date, amount, category_id, payee, tag, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, r.accountId, r.date, r.amount, r.categoryId, r.description || null, r.tag || null, now.toISOString()],
      );
      ids.push(id);
    }
  });
  return ids;
}

/** Borra los movimientos que agregó una importación. */
export async function undoImport(db: Db, ids: string[]): Promise<void> {
  await db.transaction(async () => {
    for (const id of ids) await db.run('DELETE FROM transactions WHERE id = ?', [id]);
  });
}
