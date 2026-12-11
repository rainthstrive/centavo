import type { Cents } from '../money/money';

/**
 * Lector de facturas electrónicas CFDI (versiones 3.3 y 4.0) en XML, hecho a mano y sin librerías.
 *
 * Solo lee lo que la app usa: fecha, total, forma de pago, emisor, receptor con su uso del CFDI, conceptos y el
 * folio fiscal (UUID) del timbre. No valida el sello ni consulta al SAT: la app no se conecta a Internet.
 *
 * Por seguridad no se interpreta nada del XML: no hay DTD, entidades externas ni scripts. Se buscan etiquetas
 * con expresiones regulares y solo se decodifican las entidades básicas (&amp; &lt; &gt; &quot; &apos; y &#…;).
 */

/** Lo que la app usa de una factura. */
export interface Invoice {
  /** Folio fiscal del timbre (en mayúsculas). Sirve para no anotar dos veces la misma factura. */
  uuid: string;
  version: string;
  /** 'YYYY-MM-DD' */
  date: string;
  total: Cents;
  subtotal: Cents;
  /** Clave del SAT: 01 efectivo, 03 transferencia, 04 tarjeta de crédito, 28 tarjeta de débito, 99 por definir… */
  paymentForm: string | null;
  /** PUE (una sola exhibición) o PPD (en parcialidades o diferido). */
  paymentMethod: string | null;
  issuer: { rfc: string; name: string | null };
  receiver: { rfc: string; name: string | null; use: string | null };
  /** Descripciones de los conceptos, en orden. */
  concepts: string[];
}

/** Por qué no se pudo leer: no es CFDI, no es de ingreso (nota de crédito, nómina, pago), no es en pesos o no está timbrada. */
export class InvoiceError extends Error {
  constructor(readonly reason: 'notCfdi' | 'tooBig' | 'notIncome' | 'notPesos' | 'notStamped' | 'corrupt') {
    super(reason);
  }
}

/** Tamaño máximo aceptado. Una factura normal pesa unos pocos KB. */
export const MAX_XML_BYTES = 2_000_000;

/** Decodifica las entidades básicas de XML. */
function decode(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    const code = e.startsWith('#x') ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

/** Atributos de una etiqueta de apertura, sin el prefijo de espacio de nombres. */
function attributes(tag: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of tag.matchAll(/([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const name = m[1]!.includes(':') ? m[1]!.split(':').pop()! : m[1]!;
    if (!out.has(name)) out.set(name, decode(m[2] ?? m[3] ?? ''));
  }
  return out;
}

/** Todas las etiquetas de apertura con ese nombre local (con o sin prefijo como `cfdi:`). */
function tags(xml: string, local: string): Map<string, string>[] {
  // El contenido entre comillas puede traer '>' sin escapar, por eso se salta completo.
  const re = new RegExp(`<(?:[A-Za-z_][\\w.-]*:)?${local}\\b((?:[^>"']|"[^"]*"|'[^']*')*)>`, 'g');
  return [...xml.matchAll(re)].map((m) => attributes(m[1]!));
}

/** "1234.5" → 123450 centavos. Acepta hasta 6 decimales (los permite el CFDI) y redondea al centavo. */
export function parseCfdiAmount(text: string | undefined): Cents | null {
  if (!text || !/^\d{1,15}(\.\d{1,6})?$/.test(text.trim())) return null;
  const [int, frac = ''] = text.trim().split('.');
  const six = (frac + '000000').slice(0, 6);
  const micro = Number(int) * 1_000_000 + Number(six);
  return Math.round(micro / 10_000);
}

/** Lee una factura CFDI de ingreso en pesos. Lanza `InvoiceError` si no se puede usar. */
export function parseInvoice(raw: string): Invoice {
  if (raw.length > MAX_XML_BYTES) throw new InvoiceError('tooBig');
  const xml = raw.replace(/^﻿/, '');
  const [root] = tags(xml, 'Comprobante');
  if (!root || !/^(3\.3|4\.0)$/.test(root.get('Version') ?? '')) throw new InvoiceError('notCfdi');
  if (root.get('TipoDeComprobante') !== 'I') throw new InvoiceError('notIncome');
  const currency = root.get('Moneda') ?? 'MXN';
  if (currency !== 'MXN') throw new InvoiceError('notPesos');

  const [stamp] = tags(xml, 'TimbreFiscalDigital');
  const uuid = stamp?.get('UUID')?.trim().toUpperCase();
  if (!uuid || !/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(uuid)) throw new InvoiceError('notStamped');

  const total = parseCfdiAmount(root.get('Total'));
  const subtotal = parseCfdiAmount(root.get('SubTotal'));
  const date = root.get('Fecha')?.slice(0, 10) ?? '';
  const [issuer] = tags(xml, 'Emisor');
  const [receiver] = tags(xml, 'Receptor');
  if (total === null || subtotal === null || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !issuer?.get('Rfc') || !receiver?.get('Rfc')) {
    throw new InvoiceError('corrupt');
  }
  const name = (m: Map<string, string>) => m.get('Nombre')?.trim() || null;
  return {
    uuid,
    version: root.get('Version')!,
    date,
    total,
    subtotal,
    paymentForm: root.get('FormaPago') ?? null,
    paymentMethod: root.get('MetodoPago') ?? null,
    issuer: { rfc: issuer.get('Rfc')!.trim().toUpperCase(), name: name(issuer) },
    receiver: { rfc: receiver.get('Rfc')!.trim().toUpperCase(), name: name(receiver), use: receiver.get('UsoCFDI') ?? null },
    concepts: tags(xml, 'Concepto').map((c) => c.get('Descripcion')?.trim() ?? '').filter(Boolean),
  };
}
