/** Datos FICTICIOS para las pruebas de la app (no son anatomía real). */
import type { NativeSession, User } from '@anatomy-lab/api-client';

export const USER: User = {
  id: '90000000-0000-4000-8000-000000000001',
  email: 'estudiante.ficticia@example.com',
  email_verified: true,
  email_verification_required: false,
  first_name: 'Ana',
  last_name: 'Prueba',
  roles: ['STUDENT'],
  date_joined: '2026-12-01T10:00:00Z',
};

export function session(overrides: Partial<NativeSession> = {}): NativeSession {
  return {
    access: 'access-ficticio',
    access_expires_in: 600,
    refresh: 'refresh-ficticio',
    refresh_expires_in: 604800,
    user: USER,
    ...overrides,
  };
}
