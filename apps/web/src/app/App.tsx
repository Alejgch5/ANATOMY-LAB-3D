import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { queryClient } from '../services/queryClient';
import { AppProviders } from './AppProviders';
import { routes } from './routes';

const router = createBrowserRouter(routes);

export function App() {
  return (
    <AppProviders client={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
