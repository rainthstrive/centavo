import type { Db } from '../db/types';
import type { Invoice } from '../cfdi/parse';
import { paidCash } from '../cfdi/deduction';
import type { DeductionKind } from '../tax/calc';
import type { TuitionLevel } from '../tax/tables';
import { addDeduction } from './taxes';
import { addExpense } from './transactions';

/**
 * Facturas CFDI importadas: se anotan como gasto, como deducción o las dos cosas, todo o nada.
 * La tabla `invoices` guarda el folio fiscal para no anotar dos veces la misma factura.
 */

/** Qué hacer con una factura. Al menos una de las dos. */
export interface InvoiceImport {
  /** Anotarla como gasto en esa cuenta y categoría. */
  expense?: { accountId: string; categoryId: string } | null;
  /** Anotarla como deducción personal del año de la factura. */
  deduction?: { kind: DeductionKind; student?: string; level?: TuitionLevel } | null;
}

/**
 * ¿Ya se había importado esta factura? Devuelve cuándo, o null. Si su gasto y su deducción ya se borraron
 * (desde Mis movimientos o Mis impuestos), cuenta como no importada y se puede volver a traer.
 */
export async function invoiceImportedOn(db: Db, uuid: string): Promise<string | null> {
  const [row] = await db.query<{ createdAt: string; alive: number }>(
    `SELECT i.created_at AS createdAt,
            (SELECT COUNT(*) FROM transactions t WHERE t.id = i.transaction_id)
          + (SELECT COUNT(*) FROM tax_deductions d WHERE d.id = i.deduction_id) AS alive
       FROM invoices i WHERE i.uuid = ?`,
    [uuid],
  );
  return row && row.alive > 0 ? row.createdAt : null;
}

/** Anota la factura. Lanza un error si ya estaba o si no se pidió nada. */
export async function importInvoice(db: Db, inv: Invoice, what: InvoiceImport, now = new Date()): Promise<void> {
  if (!what.expense && !what.deduction) throw new Error('Elige anotarla como gasto, como deducción o las dos');
  if (await invoiceImportedOn(db, inv.uuid)) throw new Error('Esta factura ya la habías anotado');
  const payee = inv.issuer.name ?? inv.issuer.rfc;
  await db.transaction(async () => {
    await db.run('DELETE FROM invoices WHERE uuid = ?', [inv.uuid]); // restos de una importación ya borrada
    const transactionId = what.expense
      ? await addExpense(db, { ...what.expense, amount: inv.total, date: inv.date, payee, note: inv.concepts[0] }, now)
      : null;
    const deductionId = what.deduction
      ? await addDeduction(
          db,
          {
            kind: what.deduction.kind,
            amount: inv.total,
            date: inv.date,
            description: `${payee} (factura ${inv.uuid.slice(0, 8)})`,
            paidCash: what.deduction.kind === 'medical' && paidCash(inv),
            student: what.deduction.student,
            level: what.deduction.level,
          },
          now,
        )
      : null;
    await db.run(
      `INSERT INTO invoices (uuid, date, total, issuer_rfc, issuer_name, cfdi_use, payment_form, transaction_id, deduction_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [inv.uuid, inv.date, inv.total, inv.issuer.rfc, inv.issuer.name, inv.receiver.use, inv.paymentForm, transactionId, deductionId, now.toISOString()],
    );
  });
}

/** Deshace una importación: borra la factura, su gasto y su deducción. */
export async function removeInvoice(db: Db, uuid: string): Promise<void> {
  const [row] = await db.query<{ transactionId: string | null; deductionId: string | null }>(
    'SELECT transaction_id AS transactionId, deduction_id AS deductionId FROM invoices WHERE uuid = ?',
    [uuid],
  );
  if (!row) return;
  await db.transaction(async () => {
    await db.run('DELETE FROM invoices WHERE uuid = ?', [uuid]);
    if (row.transactionId) await db.run('DELETE FROM transactions WHERE id = ?', [row.transactionId]);
    if (row.deductionId) await db.run('DELETE FROM tax_deductions WHERE id = ?', [row.deductionId]);
  });
}
