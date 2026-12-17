/**
 * Botones grandes para ir al mes anterior o al siguiente, con el mes elegido arriba.
 * Lo usan "Mis gastos" y "Mis movimientos".
 */
import { t } from '../i18n';
import { shiftMonth } from '../repos/transactions';
import { monthLabel } from './budgetText';

/**
 * Elegir mes ('YYYY-MM'). No deja pasar de `lastMonth` (normalmente el mes actual).
 * El mes va en su propia línea y los dos botones debajo: así caben en cualquier teléfono y con cualquier tamaño
 * de letra (en una sola línea, «◀ Mes anterior», «Septiembre 2026» y «Siguiente ▶» ya no cabían).
 */
export function MonthNav({ month, lastMonth, onChange }: { month: string; lastMonth: string; onChange: (month: string) => void }) {
  return (
    <nav aria-label="Elegir mes" className="flex flex-col gap-2">
      <p aria-live="polite" className="text-center text-xl font-bold">{monthLabel(month)}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onChange(shiftMonth(month, -1))} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-3 text-lg font-semibold">
          <span aria-hidden="true">◀ </span>{t('stats.prev')}
        </button>
        <button
          type="button"
          onClick={() => onChange(shiftMonth(month, 1))}
          disabled={month >= lastMonth}
          className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-3 text-lg font-semibold disabled:invisible"
        >
          {t('stats.next')}<span aria-hidden="true"> ▶</span>
        </button>
      </div>
    </nav>
  );
}
