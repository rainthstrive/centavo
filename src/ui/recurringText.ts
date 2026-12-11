import type { Frequency } from '../recurring/dates';

export function frequencyText(frequency: Frequency, day: number): string {
  return frequency === 'biweekly' ? 'Cada quincena (el 15 y el último día del mes)' : `Cada mes, el día ${day}`;
}
