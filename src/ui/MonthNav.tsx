/**
 * Un renglón para cambiar de mes: el anterior, el elegido y el siguiente.
 * Lo usan "Mis gastos" y "Mis movimientos".
 */
import { t } from '../i18n';
import { shiftMonth } from '../repos/transactions';
import { monthLabel, shortMonthLabel } from './budgetText';

/**
 * Elegir mes ('YYYY-MM'). No deja pasar de `lastMonth` (normalmente el mes actual). Cada botón dice a qué mes lleva
 * («◀ Nov»), así cabe todo en un renglón sin quedarse en una flecha sola.
 */
export function MonthNav({ month, lastMonth, onChange }: { month: string; lastMonth: string; onChange: (month: string) => void }) {
  const button = 'min-h-14 rounded-2xl border-2 border-stone-400 bg-surface px-2 text-lg font-semibold whitespace-nowrap';
  const [previous, next] = [shiftMonth(month, -1), shiftMonth(month, 1)];
  return (
    <nav aria-label="Elegir mes" className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
      <button type="button" onClick={() => onChange(previous)} aria-label={`${t('stats.prev')}: ${monthLabel(previous)}`} className={button}>
        <span aria-hidden="true">◀ {shortMonthLabel(previous).slice(0, 3)}</span>
      </button>
      <p aria-live="polite" className="text-center text-lg leading-tight font-bold">{monthLabel(month)}</p>
      {/* En el mes actual se queda su hueco, para que el nombre del mes no se mueva. */}
      <button type="button" onClick={() => onChange(next)} disabled={month >= lastMonth} aria-label={`${t('stats.next')}: ${monthLabel(next)}`} className={`${button} disabled:invisible`}>
        <span aria-hidden="true">{shortMonthLabel(next).slice(0, 3)} ▶</span>
      </button>
    </nav>
  );
}
