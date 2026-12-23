import { useSyncExternalStore } from 'react';
import type { Db } from '../db/types';
import { formatMoney, type Cents } from '../money/money';
import { getSetting, setSetting } from '../repos/settings';

/**
 * Datos ocultos en pantalla, para que quien esté al lado no vea cuánto dinero tienes. Las cantidades, el RFC y el
 * número de contrato salen como «••••» hasta tocar el botón del ojo (`PrivacyButton.tsx`).
 * Empiezan ocultos al abrir la app y se vuelven a ocultar al salir de ella, salvo que se apague el ajuste en Más.
 *
 * Regla para las pantallas: una cantidad guardada se escribe con `showMoney`, nunca con `formatMoney`
 * (`privacy.test.ts` lo revisa). Solo se ve siempre lo que la persona está escribiendo en ese momento.
 */

/** Lo que se ve en lugar de una cantidad. Siempre del mismo largo, para no dar pistas de qué tan grande es. */
export const HIDDEN_MONEY = '$••••';

const KEY = 'hideAmounts';

/** Si en este momento están ocultas. */
let hidden = false;
/** El ajuste de Más: ocultar al abrir la app y al salir de ella. */
let hideByDefault = false;
const listeners = new Set<() => void>();

/** Oculta o muestra las cantidades en toda la app, sin cambiar el ajuste guardado. */
export function setAmountsHidden(value: boolean): void {
  if (hidden === value) return;
  hidden = value;
  listeners.forEach((notify) => notify());
}

/** Si las cantidades están ocultas ahora. En un componente usa `useAmountsHidden`, que además lo vuelve a pintar. */
export const amountsHidden = () => hidden;

/** Si las cantidades están ocultas; el componente se vuelve a pintar cuando cambia. */
export function useAmountsHidden(): boolean {
  return useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, amountsHidden);
}

/** Una cantidad (en centavos) para mostrar en pantalla: «$1,250», o «$••••» si están ocultas. */
export function showMoney(cents: Cents): string {
  return hidden ? HIDDEN_MONEY : formatMoney(cents);
}

/** Un dato que identifica a la persona (RFC, número de contrato): oculto deja ver los últimos 3, para reconocerlo. */
export function showId(id: string): string {
  // Si es muy corto, los últimos 3 serían casi todo.
  return hidden ? `••••${id.length > 6 ? id.slice(-3) : ''}` : id;
}

/** Tapa las cantidades de una frase que ya estaba armada, como un aviso breve que sigue en pantalla al ocultar. */
export function hideMoneyIn(text: string): string {
  return hidden ? text.replace(/\$\d[\d,]*(\.\d+)?/g, HIDDEN_MONEY) : text;
}

/** El ajuste guardado. Encendido mientras no se apague: lo más seguro es lo que viene de fábrica. */
export async function getHideByDefault(db: Db): Promise<boolean> {
  return (await getSetting(db, KEY)) !== '0';
}

/** Aplica el ajuste al abrir la app: con él encendido, todo empieza oculto. */
export function applyPrivacy(on: boolean): void {
  hideByDefault = on;
  setAmountsHidden(on);
}

/** Guarda el ajuste y lo aplica de una vez. */
export async function setHideByDefault(db: Db, on: boolean): Promise<void> {
  applyPrivacy(on);
  await setSetting(db, KEY, on ? '1' : '0');
}

/** Al dejar la app en segundo plano se vuelve a ocultar todo, por si otra persona la abre después. */
export function hideOnLeave(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && hideByDefault) setAmountsHidden(true);
  });
}
