import { useEffect, useState } from 'react';

/**
 * Saber si el teclado del teléfono está abierto, para esconder el menú de abajo y dejarle ese espacio a la pantalla.
 * No hay un aviso directo: se nota porque la parte visible se hace mucho más baja mientras hay un campo de texto elegido.
 */

/** Lo mínimo que mide un teclado, en px; menos que eso es la barra del navegador o un cambio menor. */
const MIN_KEYBOARD = 150;

/** Si `el` es un campo que abre el teclado. */
function opensKeyboard(el: Element | null): boolean {
  if (el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && !['date', 'file', 'checkbox', 'radio', 'button', 'submit'].includes(el.type);
}

/** true mientras el teclado está abierto. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    let width = view.width;
    let tallest = view.height;
    const update = () => {
      // Al girar el teléfono cambia el ancho y la altura de referencia ya no sirve.
      if (view.width !== width) {
        width = view.width;
        tallest = view.height;
      }
      tallest = Math.max(tallest, view.height);
      setOpen(tallest - view.height > MIN_KEYBOARD && opensKeyboard(document.activeElement));
    };
    view.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    return () => {
      view.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
    };
  }, []);
  return open;
}
