import type { staticEditionEs } from './staticEdition.es';

/** Texts of the static edition, the web without a server (ADR 0056). */
export const staticEditionEn: typeof staticEditionEs = {
  badge: 'Static edition',
  banner:
    'Static edition: it works without a server, from a copy of the data. Accounts, progress, courses, assessments and payments need the full platform.',
  ctaViewer: 'Open the 3D viewer',
  modelUnavailable:
    'This host did not deliver the 3D file. On claude.ai, 3D models only reach people with access by invitation, not through the public link; the rest of the site works without them.',
  unavailable: {
    title: 'This feature needs the server',
    description:
      'This is the static edition of ANATOMY LAB 3D: the atlas, the structure cards, the 3D viewer, learning and the library work without a server. Accounts, progress, courses, assessments and payments are only in the full platform.',
    atlas: 'Explore the atlas',
  },
  status: {
    description:
      'This version has no server: it reads a copy of the public content exported from the API.',
    exportedOn: 'Copy of the data from {date}.',
    counts:
      '{structures} structures, {terms} glossary terms, {models} 3D models and {activities} learning activities.',
    needsServer:
      'They need the full platform: accounts, progress, courses, assessments and payments.',
    loading: 'Reading the copy of the data…',
    error: 'The copy of the data could not be read.',
  },
};
