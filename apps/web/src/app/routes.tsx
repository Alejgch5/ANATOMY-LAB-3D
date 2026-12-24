import type { RouteObject } from 'react-router';

import { AttemptPage } from '../features/assessments/AttemptPage';
import { EvaluationsPage } from '../features/assessments/EvaluationsPage';
import { StatisticsPage } from '../features/assessments/StatisticsPage';
import { AtlasHomePage } from '../features/atlas/AtlasHomePage';
import { PlansPage } from '../features/billing/PlansPage';
import { SimulatedCheckoutPage } from '../features/billing/SimulatedCheckoutPage';
import { SubscriptionPage } from '../features/billing/SubscriptionPage';
import { RegionPage } from '../features/atlas/RegionPage';
import { SearchPage } from '../features/atlas/SearchPage';
import { StructurePage } from '../features/atlas/StructurePage';
import { SystemPage } from '../features/atlas/SystemPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { CoursePage } from '../features/courses/CoursePage';
import { CoursesPage } from '../features/courses/CoursesPage';
import { InvitationsPage } from '../features/courses/InvitationsPage';
import { ForgotPasswordPage } from '../features/authentication/ForgotPasswordPage';
import { LoginPage } from '../features/authentication/LoginPage';
import { RegisterPage } from '../features/authentication/RegisterPage';
import { ResetPasswordPage } from '../features/authentication/ResetPasswordPage';
import { VerifyEmailPage } from '../features/authentication/VerifyEmailPage';
import { RedirectIfAuthenticated, RequireAuth } from '../features/authentication/RouteGuards';
import { InstitutionPage } from '../features/institutions/InstitutionPage';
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
import { STATIC_EDITION } from '../static-edition/flag';
import {
  StaticEditionStatusPage,
  StaticEditionUnavailablePage,
} from '../static-edition/StaticEdition';

export const routes: RouteObject[] = [
  {
    element: <MainLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <LandingPage /> },
      // Sin servidor no hay estado que comprobar: la página cuenta de qué es la copia de los datos.
      {
        path: 'status',
        element: STATIC_EDITION ? <StaticEditionStatusPage /> : <SystemStatusPage />,
      },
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
      // Planes (Fase 9, ADR 0048): públicos y sin precios.
      { path: 'plans', element: <PlansPage /> },
      // Preferencias del navegador; la sección de la cuenta solo aparece con sesión.
      { path: 'settings', element: <SettingsPage /> },
      // Enlaces de los correos: funcionan con o sin sesión abierta.
      {
        path: 'verify-email',
        element: STATIC_EDITION ? <StaticEditionUnavailablePage /> : <VerifyEmailPage />,
      },
      {
        path: 'reset-password',
        element: STATIC_EDITION ? <StaticEditionUnavailablePage /> : <ResetPasswordPage />,
      },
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
          // Plataforma universitaria (Fase 8, ADR 0045 y 0046): la autorización es del backend.
          { path: 'app/courses', element: <CoursesPage /> },
          { path: 'app/courses/:courseId', element: <CoursePage /> },
          { path: 'app/invitations', element: <InvitationsPage /> },
          { path: 'app/institutions/:institutionId', element: <InstitutionPage /> },
          // Mi plan y la página del pago simulado (solo desarrollo; ADR 0049).
          { path: 'app/subscription', element: <SubscriptionPage /> },
          { path: 'billing/simulated/:sessionId', element: <SimulatedCheckoutPage /> },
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
