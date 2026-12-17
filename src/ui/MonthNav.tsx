/**
 * Botones grandes para ir al mes anterior o al siguiente, con el mes elegido en medio.
 * Lo usan "Mis gastos" y "Mis movimientos".
 */
import { t } from '../i18n';
import { shiftMonth } from '../repos/transactions';
import { monthLabel } from './budgetText';

/** Elegir mes ('YYYY-MM'). No deja pasar de `lastMonth` (normalmente el mes actual). */
export function MonthNav({ month, lastMonth, onChange }: { month: string; lastMonth: string; onChange: (month: string) => void }) {
  return (
    <nav aria-label="Elegir mes" className="flex items-center justify-between gap-2">
      <button type="button" onClick={() => onChange(shiftMonth(month, -1))} className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold">
        <span aria-hidden="true">◀ </span>{t('stats.prev')}
      </button>
      <p aria-live="polite" className="text-center text-xl font-bold">{monthLabel(month)}</p>
      <button
        type="button"
        onClick={() => onChange(shiftMonth(month, 1))}
        disabled={month >= lastMonth}
        className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-lg font-semibold disabled:invisible"
      >
        {t('stats.next')}<span aria-hidden="true"> ▶</span>
      </button>
    </nav>
  );
}
