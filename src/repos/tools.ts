import type { Db } from '../db/types';
import { getSetting, setSetting } from './settings';

/**
 * Herramientas que se encienden y apagan desde Más. Apagada, una herramienta no aparece en ningún lado
 * ni manda avisos al teléfono; sus datos se quedan guardados y regresan al encenderla.
 * Así la app empieza sencilla (anotar gastos, ingresos y recibos) y cada quien prende solo lo que usa.
 */

/** Las herramientas que se pueden apagar. */
export type ToolId = 'forecast' | 'goals' | 'taxes' | 'investments' | 'csv';

/** Todas, en el orden en que salen en Más. */
export const TOOL_IDS: ToolId[] = ['forecast', 'goals', 'taxes', 'investments', 'csv'];

/** Qué herramientas están encendidas. */
export type Tools = Record<ToolId, boolean>;

/** Llave del ajuste de cada herramienta: '1' encendida, '0' apagada. */
const key = (id: ToolId) => `tool.${id}`;

/**
 * Si una herramienta ya tiene datos. Sirve para quien ya usaba la app antes de que existieran los interruptores
 * (o quien nunca los ha tocado): lo que ya usa sigue a la vista, y lo que no, empieza apagado.
 */
async function hasData(db: Db, id: ToolId): Promise<boolean> {
  const count = async (sql: string) => ((await db.query<{ n: number }>(sql))[0]?.n ?? 0) > 0;
  switch (id) {
    case 'goals':
      return count('SELECT COUNT(*) AS n FROM goals WHERE archived = 0');
    case 'taxes':
      return count(
        `SELECT (SELECT COUNT(*) FROM tax_years WHERE taxable_income > 0 OR filed_date IS NOT NULL)
              + (SELECT COUNT(*) FROM tax_deductions)
              + (SELECT COUNT(*) FROM invoices) AS n`,
      );
    case 'investments':
      return count("SELECT COUNT(*) AS n FROM accounts WHERE type = 'investment' AND archived = 0");
    // La previsión no guarda nada propio: se enciende sola cuando ya hay movimientos de 2 meses, que es
    // cuando empieza a ser confiable. Antes diría cosas como «te quedan unos $0».
    case 'forecast':
      return ((await db.query<{ n: number }>('SELECT COUNT(DISTINCT substr(date, 1, 7)) AS n FROM transactions'))[0]?.n ?? 0) >= 2;
    // El CSV es para quien ya sabe que lo quiere: siempre empieza apagado.
    case 'csv':
      return false;
  }
}

/** Qué herramientas están encendidas: lo que la persona eligió y, si nunca eligió, si ya tiene datos. */
export async function getTools(db: Db): Promise<Tools> {
  const out = {} as Tools;
  for (const id of TOOL_IDS) {
    const saved = await getSetting(db, key(id));
    out[id] = saved === null ? await hasData(db, id) : saved === '1';
  }
  return out;
}

/** Enciende o apaga una herramienta. No borra nada: los datos se quedan guardados. */
export async function setTool(db: Db, id: ToolId, on: boolean): Promise<void> {
  await setSetting(db, key(id), on ? '1' : '0');
}
