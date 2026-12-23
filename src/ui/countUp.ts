import { useEffect, useState } from 'react';
import type { Cents } from '../money/money';
import { lessMotion } from './effects';

/** Una cantidad que «corre» hasta su nuevo valor, como la cifra grande de Inicio después de anotar un gasto. */

/** Cuánto tarda en llegar, en ms. */
const DURATION = 600;

/**
 * Valor intermedio entre `from` y `to` (centavos) cuando ha pasado la parte `progress` (0 a 1) del recorrido.
 * Avanza de peso en peso con los centavos del final, para que los decimales no parpadeen.
 */
export function countStep(from: Cents, to: Cents, progress: number): Cents {
  if (progress >= 1) return to;
  const eased = 1 - (1 - Math.max(0, progress)) ** 3;
  return to - Math.round(((to - from) * (1 - eased)) / 100) * 100;
}

/** La última cantidad que se mostró con cada nombre, para salir de ahí la siguiente vez. */
const lastShown = new Map<string, Cents>();

/**
 * Lleva `value` desde la última cantidad mostrada con ese `name` hasta la nueva. La primera vez, o sin animaciones,
 * aparece directo. Devuelve null mientras `value` sea null.
 */
export function useCountUp(name: string, value: Cents | null): Cents | null {
  const [shown, setShown] = useState<Cents | null>(null);
  useEffect(() => {
    if (value === null) return;
    const from = lastShown.get(name) ?? value;
    lastShown.set(name, value);
    if (from === value || lessMotion()) {
      setShown(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = (now - start) / DURATION;
      setShown(countStep(from, value, progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    setShown(from);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [name, value]);
  return shown;
}
