import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { startTheme } from './ui/theme';
import { hideOnLeave } from './ui/privacy';
import { listenForOpens } from './device/open';
import './index.css';

/**
 * Punto de entrada de la app: monta <App /> en el <div id="root"> de index.html.
 * StrictMode ejecuta dos veces algunos efectos en desarrollo para encontrar errores; en el teléfono no cambia nada.
 */

// Antes de pintar nada, para que en modo oscuro no haya un destello blanco al abrir.
startTheme();
hideOnLeave();
listenForOpens();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
