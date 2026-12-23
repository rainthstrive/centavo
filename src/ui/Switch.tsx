import type { ReactNode } from 'react';

/** Interruptor grande con su nombre, una explicación y el estado escrito (nunca solo el color). */
export function Switch({
  on,
  label,
  detail,
  states = ['Encendida', 'Apagada'],
  onClick,
}: {
  on: boolean;
  label: ReactNode;
  detail: string;
  /** Cómo se escribe encendido y apagado, para que concuerde con el nombre («Encendidos», «Apagados»). */
  states?: [string, string];
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={`flex min-h-16 w-full items-center gap-4 rounded-2xl border-2 px-5 py-4 text-left ${
        on ? 'border-emerald-800 bg-emerald-50' : 'border-stone-300 bg-surface'
      }`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xl font-semibold">{label}</span>
        <span className="text-lg text-stone-700">{detail}</span>
      </span>
      <span className="flex shrink-0 flex-col items-center gap-1">
        <span aria-hidden="true" className={`relative h-8 w-14 rounded-full transition-colors ${on ? 'bg-emerald-800' : 'bg-stone-300'}`}>
          <span className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white transition-transform ${on ? 'translate-x-6' : ''}`} />
        </span>
        <span className={`text-base ${on ? 'font-bold text-emerald-900' : 'text-stone-700'}`}>{on ? states[0] : states[1]}</span>
      </span>
    </button>
  );
}
