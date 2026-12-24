import { atlasEn } from '@anatomy-lab/anatomy-domain/messages';

import { assessmentsEn } from './assessments.en';
import { billingEn } from './billing.en';
import { coursesEn } from './courses.en';
import type { Messages } from './es';
import { learningEn } from './learning.en';
import { staticEditionEn } from './staticEdition.en';
import { viewerEn } from './viewer.en';

/** User interface texts in English (additional language). */
export const en: Messages = {
  app: {
    name: 'ANATOMY LAB 3D',
    tagline: 'Explore. Understand. Relate. Learn.',
    devBadge: 'Development build · Phase 10: production',
  },
  nav: {
    skipToContent: 'Skip to main content',
    mainNavigation: 'Main navigation',
    home: 'Home',
    status: 'System status',
    login: 'Sign in',
    register: 'Create account',
    dashboard: 'My dashboard',
    progress: 'My progress',
    logout: 'Sign out',
    loggingOut: 'Signing out…',
    signedInAs: 'Signed in as {email}',
  },
  preferences: {
    switchToLight: 'Switch to light theme',
    switchToDark: 'Switch to dark theme',
    language: 'Language',
  },
  settings: {
    nav: 'Settings',
    title: 'Settings',
    description:
      'Appearance, language, 3D viewer and account. Preferences are stored in this browser.',
    appearance: 'Appearance',
    themes: { dark: 'Dark', light: 'Light' },
    language: 'Language',
    viewer: {
      title: '3D viewer',
      quality: 'Graphics quality',
      qualityAuto: 'Based on this device (recommended)',
      motion: 'Camera movements',
      motionOptions: {
        system: 'Follow the system (no animation if your device asks for reduced motion)',
        on: 'Animated',
        off: 'No animation',
      },
    },
    account: {
      title: 'Account',
      email: 'Email',
      verified: 'Verified',
      password: 'Password',
      passwordHelp:
        'We will send you a link to choose a new one. Changing it signs you out everywhere.',
      sendLink: 'Send me the link',
      sending: 'Sending…',
      sent: 'We have sent the link to {email}.',
      signIn: 'Sign in to manage your account.',
    },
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
      forgotPassword: 'Forgot your password?',
    },
    forgot: {
      title: 'Reset your password',
      subtitle: 'We will send you a one-time link to choose a new password.',
      submit: 'Send the link',
      submitting: 'Sending…',
      back: 'Back to sign in',
      sent: 'If an account exists for that address, we have sent it a link to reset the password. Check your email.',
    },
    reset: {
      title: 'Choose a new password',
      subtitle: 'Changing it signs you out of every open session.',
      submit: 'Change the password',
      submitting: 'Changing…',
      done: 'Password changed. You can now sign in with the new one.',
      signIn: 'Sign in',
      missingToken: 'The link is not valid: the code is missing. Ask for a new one.',
      requestAgain: 'Ask for a new link',
    },
    verify: {
      title: 'Verify your email',
      checking: 'Checking the link…',
      done: 'Email verified. Thank you!',
      failed: 'The link is invalid or has expired.',
      continue: 'Go to my dashboard',
      missingToken: 'The link is not valid: the code is missing.',
    },
    verification: {
      pending:
        'You have not verified your email yet. Open the link we sent you when you created the account.',
      required:
        'Confirm your email to save your progress and report errors: open the link we sent you when you created the account.',
      resend: 'Resend the link',
      resending: 'Sending…',
      sent: 'We have sent you a new confirmation link.',
      already: 'Your email is already verified.',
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
    nextTitle: 'Learning',
    nextText:
      'Follow lessons, guided tours and guided dissections on the 3D model, take assessments and browse the library. Guided activities are FICTITIOUS test content for now. Your university courses are in “My courses”.',
    openLearning: 'Go to learning',
  },
  roles: {
    STUDENT: 'Student',
    TEACHER: 'Teacher',
    ANATOMY_EDITOR: 'Anatomy editor',
    ACADEMIC_REVIEWER: 'Academic reviewer',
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
  learning: learningEn,
  assessments: assessmentsEn,
  courses: coursesEn,
  billing: billingEn,
  staticEdition: staticEditionEn,
};
