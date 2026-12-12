import { useId, type Ref } from 'react';

/** Campo grande para escribir una cantidad en pesos, con ayuda y mensaje de error accesibles. */
export function MoneyInput({
  label,
  value,
  onChange,
  hint,
  error,
  size = 'big',
  inputRef,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string | false;
  size?: 'big' | 'normal';
  /** Para poner el cursor en el campo desde fuera (por ejemplo, después de guardar). */
  inputRef?: Ref<HTMLInputElement>;
  /** Abre el teclado al entrar a la pantalla. */
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xl font-semibold">{label}</label>
      <div className="flex items-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-4 focus-within:border-emerald-800">
        <span aria-hidden="true" className={`${size === 'big' ? 'text-3xl' : 'text-2xl'} text-stone-600`}>$</span>
        <input
          id={id}
          ref={inputRef}
          autoFocus={autoFocus}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={hint || error ? `${id}-hint` : undefined}
          aria-invalid={error ? true : undefined}
          className={`min-h-16 w-full bg-transparent ${size === 'big' ? 'text-4xl' : 'text-2xl'} font-bold outline-none`}
        />
      </div>
      {(hint || error) && (
        <p id={`${id}-hint`} className={error ? 'font-semibold text-red-800' : 'text-stone-600'}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
