/**
 * Facturas CFDI inventadas para las pruebas (RFC genéricos y UUID ficticios). Nunca datos reales.
 */
export function fakeInvoice(o: Partial<{
  version: string;
  type: string;
  currency: string;
  total: string;
  form: string;
  method: string;
  use: string;
  uuid: string;
  date: string;
  issuerName: string;
  concept: string;
}> = {}): string {
  const v = {
    version: '4.0', type: 'I', currency: 'MXN', total: '1160.00', form: '04', method: 'PUE', use: 'D01',
    uuid: '11111111-2222-3333-4444-555555555555', date: '2026-11-20T10:15:00', issuerName: 'CONSULTORIO EJEMPLO',
    concept: 'Consulta médica', ...o,
  };
  return `﻿<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="${v.version}" Fecha="${v.date}" SubTotal="1000.00"
  Moneda="${v.currency}" Total="${v.total}" TipoDeComprobante="${v.type}" FormaPago="${v.form}" MetodoPago="${v.method}">
  <cfdi:Emisor Rfc="EKU9003173C9" Nombre="${v.issuerName}" RegimenFiscal="612"/>
  <cfdi:Receptor Rfc="XAXX010101000" Nombre="PERSONA DE PRUEBA" UsoCFDI="${v.use}"/>
  <cfdi:Conceptos>
    <cfdi:Concepto ClaveProdServ="85121600" Cantidad="1" Descripcion="${v.concept}" ValorUnitario="1000.00" Importe="1000.00"/>
  </cfdi:Conceptos>
  <cfdi:Complemento>
    <tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigitalv11" Version="1.1" UUID="${v.uuid}"/>
  </cfdi:Complemento>
</cfdi:Comprobante>`;
}
