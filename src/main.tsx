import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './index.css';

/**
 * Punto de entrada de la app: monta <App /> en el <div id="root"> de index.html.
 * StrictMode ejecuta dos veces algunos efectos en desarrollo para encontrar errores; en el teléfono no cambia nada.
 */

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
