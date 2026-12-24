import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import './styles/index.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('No se encontró el elemento #root en index.html.');
}

function start(root: HTMLElement) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// Se compara la variable aquí y no el valor de static-edition/flag: así el empaquetador ve un
// literal y, fuera de la edición estática, quita la rama y la API estática no entra en el paquete.
if (import.meta.env.VITE_STATIC_EDITION === 'true') {
  // Sin servidor: la API la responden los datos exportados (ADR 0056).
  void import('./static-edition/install').then(({ installStaticApi }) => {
    installStaticApi();
    start(container);
  });
} else {
  start(container);
}
