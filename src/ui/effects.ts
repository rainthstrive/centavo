import type { Db } from '../db/types';
import { getSetting, setSetting } from '../repos/settings';

/**
 * Animaciones y sonidos de la app, con un interruptor para cada cosa en Más. Los dos empiezan encendidos.
 * Los sonidos se generan en el teléfono (Web Audio), sin archivos ni librerías, y son cortos y suaves.
 * Nunca son la única señal de algo: siempre los acompaña el aviso escrito.
 */

/** Lo que se puede encender o apagar. */
export type Effect = 'animations' | 'sounds';
/** Qué está encendido. */
export type Effects = Record<Effect, boolean>;

/** Lo encendido en este momento, para poder consultarlo sin leer la base en cada toque. */
const current: Effects = { animations: true, sounds: true };

/** Lee lo que la persona eligió; lo que nunca ha tocado está encendido. */
export async function getEffects(db: Db): Promise<Effects> {
  return {
    animations: (await getSetting(db, 'animations')) !== '0',
    sounds: (await getSetting(db, 'sounds')) !== '0',
  };
}

/** Aplica lo elegido a toda la app. Sin animaciones, `index.css` las apaga con `data-motion="off"`. */
export function applyEffects(effects: Effects): void {
  Object.assign(current, effects);
  document.documentElement.dataset.motion = effects.animations ? 'on' : 'off';
}

/** Guarda un interruptor y lo aplica. */
export async function setEffect(db: Db, effect: Effect, on: boolean): Promise<void> {
  applyEffects({ ...current, [effect]: on });
  await setSetting(db, effect, on ? '1' : '0');
}

/** Si hay que evitar el movimiento: lo apagó en Más o pidió menos movimiento en los ajustes de su teléfono. */
export function lessMotion(): boolean {
  return !current.animations || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Los sonidos que hay: anotar un gasto, recibir dinero, terminar algo (pagar, pasar o apartar), lograr una meta y deshacer. */
export type Sound = 'expense' | 'income' | 'done' | 'goal' | 'undo';

/** Notas de cada sonido: frecuencia en Hz y en qué segundo empieza. Suben cuando es algo bueno y bajan al deshacer. */
export const soundNotes: Record<Sound, { hz: number; at: number }[]> = {
  expense: [{ hz: 659, at: 0 }],
  income: [{ hz: 784, at: 0 }, { hz: 1047, at: 0.09 }],
  done: [{ hz: 523, at: 0 }, { hz: 784, at: 0.1 }],
  goal: [{ hz: 523, at: 0 }, { hz: 659, at: 0.1 }, { hz: 784, at: 0.2 }, { hz: 1047, at: 0.32 }],
  undo: [{ hz: 523, at: 0 }, { hz: 392, at: 0.09 }],
};

/** Cuánto dura cada nota, en segundos, contando lo que tarda en apagarse. */
const NOTE_SECONDS = 0.28;
/** Volumen máximo de una nota (1 es el del teléfono): bajito a propósito. */
const VOLUME = 0.14;

let audio: AudioContext | null = null;
let sleepTimer: ReturnType<typeof setTimeout> | undefined;

/** Toca un sonido, si están encendidos. Si el teléfono no puede, no pasa nada. */
export async function playSound(sound: Sound): Promise<void> {
  if (!current.sounds || typeof AudioContext === 'undefined') return;
  try {
    audio ??= new AudioContext();
    clearTimeout(sleepTimer);
    await audio.resume();
    const start = audio.currentTime + 0.01;
    for (const { hz, at } of soundNotes[sound]) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.type = 'sine';
      tone.frequency.value = hz;
      // Entra y se apaga poco a poco: un corte seco suena como un chasquido.
      volume.gain.setValueAtTime(0.0001, start + at);
      volume.gain.exponentialRampToValueAtTime(VOLUME, start + at + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + at + NOTE_SECONDS);
      tone.connect(volume).connect(audio.destination);
      tone.start(start + at);
      tone.stop(start + at + NOTE_SECONDS);
    }
    // Entre sonidos el audio se duerme, para no gastar batería.
    sleepTimer = setTimeout(() => void audio?.suspend(), 1500);
  } catch (err) {
    console.error(err);
  }
}
