import type { RouteObject } from 'react-router';

import { DashboardPage } from '../features/dashboard/DashboardPage';
import { LoginPage } from '../features/authentication/LoginPage';
import { RegisterPage } from '../features/authentication/RegisterPage';
import { RedirectIfAuthenticated, RequireAuth } from '../features/authentication/RouteGuards';
import { LandingPage } from '../features/landing/LandingPage';
import { SystemStatusPage } from '../features/system-status/SystemStatusPage';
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
];
