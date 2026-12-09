import type { Messages } from './es';
import { atlasEn } from './atlas.en';
import { viewerEn } from './viewer.en';

/** User interface texts in English (additional language). */
export const en: Messages = {
  app: {
    name: 'ANATOMY LAB 3D',
    tagline: 'Explore. Understand. Relate. Learn.',
    devBadge: 'Development build · Phase 4: integrated atlas',
  },
  nav: {
    skipToContent: 'Skip to main content',
    mainNavigation: 'Main navigation',
    home: 'Home',
    status: 'System status',
    login: 'Sign in',
    register: 'Create account',
    dashboard: 'My dashboard',
    logout: 'Sign out',
    loggingOut: 'Signing out…',
    signedInAs: 'Signed in as {email}',
  },
  preferences: {
    switchToLight: 'Switch to light theme',
    switchToDark: 'Switch to dark theme',
    language: 'Language',
    spanish: 'Spanish',
    english: 'English',
  },
  landing: {
    title: '3D human anatomy for universities',
    description:
      'A platform to study the human body through its structures, spatial relationships, functions and clinical implications, with verified and referenced academic content.',
    ctaRegister: 'Create a free account',
    ctaLogin: 'I already have an account',
    ctaDashboard: 'Go to my dashboard',
    ctaAtlas: 'Explore the atlas',
    buildingTitle: 'What we are building',
    buildingNotice:
      'These capabilities are part of the product plan and will be delivered in phases. Available today: the technical foundation (accounts, secure sessions and system status), the atlas with cards, relationships and search, and the 3D viewer connected to it. All published anatomical content is, for now, FICTITIOUS test content: the anatomical review and licensed models are still pending.',
    pillars: {
      atlasTitle: 'Interactive 3D atlas',
      atlasText:
        'Exploration by systems and regions, with selection, isolation, transparency and dissection layers.',
      relationsTitle: 'Anatomical relationships',
      relationsText:
        'Innervation, blood supply, drainage and topographic relations represented as a network of structures.',
      assessmentTitle: 'Practical assessment',
      assessmentText: '3D identification, Spotter-style exams and clinical cases with feedback.',
      classroomTitle: 'University classroom',
      classroomText: 'Courses, groups and learning analytics for teachers and institutions.',
    },
    principle:
      'Guiding principle: anatomical accuracy comes before content volume. All published content will have verifiable sources and specialised human review.',
  },
  auth: {
    login: {
      title: 'Sign in',
      subtitle: 'Use your email address and password.',
      submit: 'Sign in',
      submitting: 'Signing in…',
      noAccount: "Don't have an account yet?",
      createAccount: 'Create one',
    },
    register: {
      title: 'Create account',
      subtitle: 'New accounts start with the student role.',
      submit: 'Create account',
      submitting: 'Creating account…',
      haveAccount: 'Already have an account?',
      signIn: 'Sign in',
      passwordHint:
        'At least {min} characters. Avoid common passwords or passwords similar to your name or email.',
    },
    fields: {
      email: 'Email address',
      password: 'Password',
      passwordConfirm: 'Confirm password',
      firstName: 'First name',
      lastName: 'Last name',
    },
    validation: {
      required: 'This field is required.',
      email: 'Enter a valid email address.',
      passwordLength: 'The password must be at least {min} characters long.',
      passwordMismatch: 'The passwords do not match.',
    },
  },
  dashboard: {
    title: 'My dashboard',
    welcome: 'Hello, {name}',
    accountTitle: 'Your account',
    email: 'Email address',
    roles: 'Roles',
    memberSince: 'Member since',
    loadError: 'Your account details could not be loaded.',
    nextTitle: 'Anatomy atlas',
    nextText:
      'Search structures, read their card and relationships and open them in the 3D viewer. For now the content is FICTITIOUS test content. The library, lessons and assessments will arrive in the next phases.',
  },
  roles: {
    STUDENT: 'Student',
    TEACHER: 'Teacher',
    ANATOMY_EDITOR: 'Anatomy editor',
    INSTITUTION_ADMIN: 'Institution administrator',
    SYSTEM_ADMIN: 'System administrator',
  },
  status: {
    title: 'System status',
    description: 'Live check of the API and its dependencies.',
    api: 'API (Django)',
    database: 'Database (PostgreSQL)',
    cache: 'Cache and queues (Redis)',
    ok: 'Operational',
    error: 'Failing',
    checking: 'Checking…',
    unreachable: 'The API could not be reached.',
    version: 'API version',
    lastCheck: 'Last check',
    latency: '{ms} ms',
    refresh: 'Check again',
    footerLabel: 'System status: {state}',
  },
  errors: {
    network: 'Could not connect to the server. Check your connection and try again.',
    server: 'The server is not available right now. Please try again later.',
    unexpected: 'An unexpected error occurred.',
  },
  notFound: {
    title: 'Page not found',
    description: 'The page you are looking for does not exist or has moved.',
    back: 'Back to home',
  },
  common: {
    loading: 'Loading…',
    footer: '3D human anatomy platform for universities.',
  },
  atlas: atlasEn,
  viewer: viewerEn,
};
