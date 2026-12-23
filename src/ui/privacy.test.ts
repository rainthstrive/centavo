import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { migrate } from '../db/migrations';
import { openMemoryDb } from '../db/node';
import { describeBalance } from './accountText';
import { about } from './forecastText';
import { hasPrivacyButton } from './PrivacyButton';
import { amountsHidden, applyPrivacy, getHideByDefault, hideMoneyIn, setAmountsHidden, setHideByDefault, showId, showMoney } from './privacy';

describe('datos ocultos', () => {
  afterEach(() => applyPrivacy(false));

  it('oculta cantidades y frases, siempre con el mismo largo', () => {
    expect([showMoney(1_250_00), about(1_234_00)]).toEqual(['$1,250', '$1,200']);
    setAmountsHidden(true);
    expect([showMoney(5_00), showMoney(1_000_000_50), about(1_234_00)]).toEqual(['$••••', '$••••', '$••••']);
    expect(describeBalance({ type: 'debit', balance: 9_000_00 }).text).toBe('Tienes $••••');
  });

  it('tapa las cantidades de un aviso que ya estaba en pantalla', () => {
    const text = 'Gasto guardado: $1,150.50. Te quedan $90 de $2,000.';
    expect(hideMoneyIn(text)).toBe(text);
    setAmountsHidden(true);
    expect(hideMoneyIn(text)).toBe('Gasto guardado: $••••. Te quedan $•••• de $••••.');
  });

  it('del RFC o contrato deja ver solo el final', () => {
    expect(showId('XAXX010101000')).toBe('XAXX010101000');
    setAmountsHidden(true);
    expect([showId('XAXX010101ABC'), showId('1234')]).toEqual(['••••ABC', '••••']);
  });

  it('empieza oculto hasta que se apaga en Más', async () => {
    const db = openMemoryDb();
    await migrate(db);
    expect(await getHideByDefault(db)).toBe(true);
    applyPrivacy(true);
    expect(amountsHidden()).toBe(true);
    await setHideByDefault(db, false);
    expect([amountsHidden(), await getHideByDefault(db)]).toEqual([false, false]);
  });

  it('el ojo sale donde hay cantidades guardadas', () => {
    for (const path of ['/', '/resumen', '/movimientos/abc', '/cuentas', '/cuentas/abc', '/impuestos/factura']) expect(hasPrivacyButton(path), path).toBe(true);
    for (const path of ['/bienvenida', '/gasto', '/ingreso', '/cuentas/nueva', '/categorias/abc', '/mas/herramientas']) expect(hasPrivacyButton(path), path).toBe(false);
  });

  it('las pantallas escriben cantidades con showMoney', () => {
    // Estos muestran lo que la persona está escribiendo en ese momento.
    const allowed = new Set(['privacy.ts', 'split.ts', 'screens/ExpenseScreen.tsx']);
    for (const file of readdirSync('src/ui', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))) {
      if (!allowed.has(file)) expect(readFileSync(`src/ui/${file}`, 'utf8'), `${file}: usa showMoney de privacy.ts`).not.toMatch(/formatMoney|style: 'currency'/);
    }
  });
});
