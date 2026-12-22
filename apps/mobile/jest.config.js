/**
 * Pruebas de la app con jest-expo (React Native en Node) y Testing Library.
 *
 * pnpm guarda los paquetes en node_modules/.pnpm, así que la lista de paquetes que Babel debe
 * transformar admite ese prefijo; los paquetes del monorepositorio se publican como TypeScript.
 *
 * @type {import('jest').Config}
 */
module.exports = {
  preset: 'jest-expo',
  // API ficticia para las pruebas: las peticiones se simulan con un fetch de prueba.
  setupFiles: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(?:\\.pnpm/[^/]+/node_modules/)?(' +
      [
        '(jest-)?react-native',
        '@react-native(-community)?',
        'expo(nent)?',
        '@expo(nent)?/.*',
        'expo-.*',
        'react-navigation',
        '@react-navigation/.*',
        '@anatomy-lab/.*',
        'openapi-fetch',
      ].join('|') +
      '))',
  ],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    'app/**/*.{ts,tsx}',
    '!src/**/*.test.{ts,tsx}',
    '!src/test/**',
  ],
  coverageReporters: ['text-summary', 'text'],
};
