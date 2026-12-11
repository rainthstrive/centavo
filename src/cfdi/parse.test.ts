import { describe, expect, it } from 'vitest';
import { InvoiceError, parseCfdiAmount, parseInvoice } from './parse';
import { deductionFor, invoiceWarnings, paymentFormText } from './deduction';
import { fakeInvoice } from './testInvoice';

const reason = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof InvoiceError ? e.reason : 'other';
  }
  return 'none';
};

describe('lector de CFDI', () => {
  it('lee lo que la app usa de una factura 4.0', () => {
    const i = parseInvoice(fakeInvoice());
    expect(i).toEqual({
      uuid: '11111111-2222-3333-4444-555555555555',
      version: '4.0',
      date: '2026-11-20',
      total: 1160_00,
      subtotal: 1000_00,
      paymentForm: '04',
      paymentMethod: 'PUE',
      issuer: { rfc: 'EKU9003173C9', name: 'CONSULTORIO EJEMPLO' },
      receiver: { rfc: 'XAXX010101000', name: 'PERSONA DE PRUEBA', use: 'D01' },
      concepts: ['Consulta médica'],
    });
  });

  it('acepta 3.3, entidades y un > dentro de un atributo', () => {
    const i = parseInvoice(fakeInvoice({ version: '3.3', issuerName: 'DR. LÓPEZ &amp; ASOC.', concept: 'Estudio > 2 placas &#241;' }));
    expect(i.issuer.name).toBe('DR. LÓPEZ & ASOC.');
    expect(i.concepts).toEqual(['Estudio > 2 placas ñ']);
  });

  it('rechaza lo que no puede usar', () => {
    expect(reason(() => parseInvoice('<html></html>'))).toBe('notCfdi');
    expect(reason(() => parseInvoice(fakeInvoice({ type: 'E' })))).toBe('notIncome');
    expect(reason(() => parseInvoice(fakeInvoice({ currency: 'USD' })))).toBe('notPesos');
    expect(reason(() => parseInvoice(fakeInvoice({ uuid: '' })))).toBe('notStamped');
    expect(reason(() => parseInvoice(fakeInvoice({ total: 'mil' })))).toBe('corrupt');
    expect(reason(() => parseInvoice('x'.repeat(2_000_001)))).toBe('tooBig');
  });

  it('importes con hasta 6 decimales', () => {
    expect(parseCfdiAmount('1160')).toBe(1160_00);
    expect(parseCfdiAmount('0.125')).toBe(13);
    expect(parseCfdiAmount('99.994999')).toBe(99_99);
    expect(parseCfdiAmount('-5')).toBeNull();
    expect(parseCfdiAmount('1e5')).toBeNull();
  });
});

describe('deducción de una factura', () => {
  it('el uso del CFDI dice qué deducción es', () => {
    expect(deductionFor('D01')?.kind).toBe('medical');
    expect(deductionFor('D07')?.kind).toBe('insurance');
    expect(deductionFor('D10')?.kind).toBe('tuition');
    expect(deductionFor('G03')).toBeNull();
    expect(paymentFormText('28')).toBe('Tarjeta de débito');
  });

  it('avisa si no cuenta o si falta algo', () => {
    expect(invoiceWarnings(parseInvoice(fakeInvoice()))).toEqual([]);
    expect(invoiceWarnings(parseInvoice(fakeInvoice({ form: '01' }))).join()).toMatch(/efectivo/);
    expect(invoiceWarnings(parseInvoice(fakeInvoice({ use: 'G03' }))).join()).toMatch(/solo como gasto/);
    expect(invoiceWarnings(parseInvoice(fakeInvoice({ method: 'PPD', form: '99' }))).join()).toMatch(/comprobante de pago/);
  });
});
