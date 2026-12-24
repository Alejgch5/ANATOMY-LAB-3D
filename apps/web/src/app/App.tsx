import { createBrowserRouter, createHashRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { queryClient } from '../services/queryClient';
import { STATIC_EDITION } from '../static-edition/flag';
import { AppProviders } from './AppProviders';
import { routes } from './routes';

// La edición estática se sirve como archivos sueltos (sin servidor que devuelva index.html en
// cada ruta): navega con la parte # de la dirección.
const router = STATIC_EDITION ? createHashRouter(routes) : createBrowserRouter(routes);

export function App() {
  return (
    <AppProviders client={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
