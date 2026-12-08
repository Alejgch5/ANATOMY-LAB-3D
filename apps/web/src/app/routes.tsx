import type { RouteObject } from 'react-router';

import { DashboardPage } from '../features/dashboard/DashboardPage';
import { LoginPage } from '../features/authentication/LoginPage';
import { RegisterPage } from '../features/authentication/RegisterPage';
import { RedirectIfAuthenticated, RequireAuth } from '../features/authentication/RouteGuards';
import { LandingPage } from '../features/landing/LandingPage';
import { SystemStatusPage } from '../features/system-status/SystemStatusPage';
import { AssetListPage } from '../features/viewer/AssetListPage';
import { LazyViewerPage } from '../features/viewer/LazyViewerPage';
import { MainLayout } from '../layouts/MainLayout';
import { NotFoundPage } from './NotFoundPage';
import { RouteErrorPage } from './RouteErrorPage';

export const routes: RouteObject[] = [
  {
    element: <MainLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <LandingPage /> },
      { path: 'status', element: <SystemStatusPage /> },
      // El atlas 3D es público: el contenido anatómico fundamental no requiere suscripción.
      { path: 'viewer', element: <AssetListPage /> },
      {
        element: <RedirectIfAuthenticated />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [{ path: 'app', element: <DashboardPage /> }],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    // Visor a pantalla completa: cabecera de la aplicación y el lienzo ocupa el resto.
    element: <MainLayout variant="fullscreen" />,
    errorElement: <RouteErrorPage />,
    children: [{ path: 'viewer/:assetId', element: <LazyViewerPage /> }],
  },
];
