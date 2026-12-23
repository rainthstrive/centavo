import { useEffect, useState } from 'react';
import { useAmountsHidden } from './privacy';

/**
 * Para campos de cantidad que pueden venir ya llenos (el saldo de una cuenta, un límite). Con los datos ocultos, lo que
 * venía lleno se ve como «••••» hasta tocar el campo. Lo que la persona escribe ahí sí se queda a la vista, para que
 * lo revise antes de guardar.
 * Recibe el valor y su `onChange`; devuelve las propiedades del `<input>`, con `value` ya oculto si toca.
 */
export function useHiddenInput(value: string, onChange: (v: string) => void) {
  const hidden = useAmountsHidden();
  const [focused, setFocused] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  // Al ocultar se tapa todo, también lo recién escrito.
  useEffect(() => {
    if (hidden) setTyped(null);
  }, [hidden]);

  const covered = hidden && !focused && value !== '' && value !== typed;
  return {
    value: covered ? '••••' : value,
    onChange: (e: { target: { value: string } }) => {
      setTyped(e.target.value);
      onChange(e.target.value);
    },
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  };
}
