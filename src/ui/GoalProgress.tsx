import { formatMoney } from '../money/money';
import type { GoalOverview } from '../repos/goals';

/**
 * Barra de avance de una meta con lo que llevas, cuánto es la meta y lo que falta.
 */

/** Avance de `goal` en texto y en barra. La barra tiene `role=progressbar` para que el lector de pantalla la lea. */
export function GoalProgress({ goal }: { goal: GoalOverview }) {
  const pct = Math.round(goal.plan.ratio * 100);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-lg">
        Llevas <strong>{formatMoney(goal.plan.saved)}</strong> de {formatMoney(goal.plan.target)} ({pct} %)
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`Avance de ${goal.name}`}
        className="h-5 rounded-full bg-stone-200"
      >
        <div className="bar-grow h-5 rounded-full bg-emerald-700" style={{ width: `${pct}%` }} />
      </div>
      {!goal.plan.reached && <p className="text-lg text-stone-700">Te faltan {formatMoney(goal.plan.remaining)}</p>}
    </div>
  );
}
