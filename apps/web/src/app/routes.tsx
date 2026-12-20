import type { RouteObject } from 'react-router';

import { AttemptPage } from '../features/assessments/AttemptPage';
import { EvaluationsPage } from '../features/assessments/EvaluationsPage';
import { StatisticsPage } from '../features/assessments/StatisticsPage';
import { AtlasHomePage } from '../features/atlas/AtlasHomePage';
import { RegionPage } from '../features/atlas/RegionPage';
import { SearchPage } from '../features/atlas/SearchPage';
import { StructurePage } from '../features/atlas/StructurePage';
import { SystemPage } from '../features/atlas/SystemPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { ForgotPasswordPage } from '../features/authentication/ForgotPasswordPage';
import { LoginPage } from '../features/authentication/LoginPage';
import { RegisterPage } from '../features/authentication/RegisterPage';
import { ResetPasswordPage } from '../features/authentication/ResetPasswordPage';
import { VerifyEmailPage } from '../features/authentication/VerifyEmailPage';
import { RedirectIfAuthenticated, RequireAuth } from '../features/authentication/RouteGuards';
import { LandingPage } from '../features/landing/LandingPage';
import { ActivityPage } from '../features/learning/ActivityPage';
import { LearningHomePage } from '../features/learning/LearningHomePage';
import { ProgressPage } from '../features/learning/ProgressPage';
import { LibraryPage } from '../features/library/LibraryPage';
import { SettingsPage } from '../features/settings/SettingsPage';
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
      // El atlas y el visor 3D son públicos: el contenido anatómico fundamental no requiere
      // suscripción (ADR 0016).
      { path: 'atlas', element: <AtlasHomePage /> },
      { path: 'atlas/search', element: <SearchPage /> },
      { path: 'atlas/systems/:code', element: <SystemPage /> },
      { path: 'atlas/regions/:code', element: <RegionPage /> },
      { path: 'atlas/structures/:id', element: <StructurePage /> },
      { path: 'viewer', element: <AssetListPage /> },
      // Aprendizaje y biblioteca: públicos; el progreso se guarda solo con sesión (Fase 5).
      { path: 'learning', element: <LearningHomePage /> },
      { path: 'learning/:kind/:slug', element: <ActivityPage /> },
      { path: 'library', element: <LibraryPage /> },
      // Laboratorio de evaluación (Fase 6, ADR 0040): evaluaciones públicas; intentos con sesión.
      { path: 'evaluations', element: <EvaluationsPage /> },
      // Preferencias del navegador; la sección de la cuenta solo aparece con sesión.
      { path: 'settings', element: <SettingsPage /> },
      // Enlaces de los correos: funcionan con o sin sesión abierta.
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      {
        element: <RedirectIfAuthenticated />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          { path: 'app', element: <DashboardPage /> },
          { path: 'app/progress', element: <ProgressPage /> },
          { path: 'evaluations/attempts/:attemptId', element: <AttemptPage /> },
          { path: 'evaluations/statistics', element: <StatisticsPage /> },
        ],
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
