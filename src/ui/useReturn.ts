import { useEffect, useRef } from 'react';

/**
 * Llama a `onReturn` cada vez que la persona vuelve a la app después de dejarla en segundo plano. Sin esto, si la app
 * se queda abierta de un día para otro, la pantalla seguiría mostrando lo de ayer.
 */
export function useReturn(onReturn: () => void) {
  const latest = useRef(onReturn);
  latest.current = onReturn;
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') latest.current();
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
}
