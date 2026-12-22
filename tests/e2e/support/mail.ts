import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect } from '@playwright/test';

/**
 * Buzón de desarrollo. En desarrollo, Django guarda cada correo en un archivo
 * (config.settings.development, EMAIL_BACKEND en archivos) en apps/backend/tmp/emails, que
 * Docker Compose monta desde el repositorio: las pruebas leen ahí los enlaces de un solo uso.
 * E2E_MAIL_DIR permite indicar otra carpeta.
 */
const MAIL_DIR =
  process.env.E2E_MAIL_DIR ??
  fileURLToPath(new URL('../../../apps/backend/tmp/emails', import.meta.url));

/** Django separa los mensajes de un mismo archivo con una línea de 79 guiones. */
const SEPARATOR = new RegExp(`\\n-{79}\\n`);

async function messages(): Promise<string[]> {
  let names: string[];
  try {
    names = (await readdir(MAIL_DIR)).filter((name) => name.endsWith('.log')).sort();
  } catch {
    return []; // Aún no se ha enviado ningún correo.
  }
  const files = await Promise.all(names.map((name) => readFile(join(MAIL_DIR, name), 'utf8')));
  return files.flatMap((content) => content.split(SEPARATOR)).filter((text) => text.trim());
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Espera el correo más reciente enviado a `to` con un enlace a `pathname` (por ejemplo,
 * /verify-email) y devuelve la ruta del enlace con su ?token=, lista para page.goto.
 * El texto plano de los correos va en 8 bits: el enlace se lee tal cual.
 */
export async function waitForEmailLink(to: string, pathname: string): Promise<string> {
  const recipient = new RegExp(`^To: ${escape(to)}$`, 'm');
  const link = new RegExp(`https?://[^\\s"<>]+?(${escape(pathname)}\\?token=[^\\s"<>]+)`);
  let found = '';
  await expect
    .poll(
      async () => {
        const match = (await messages())
          .reverse()
          .filter((message) => recipient.test(message))
          .map((message) => link.exec(message)?.[1])
          .find(Boolean);
        found = match ?? '';
        return found !== '';
      },
      { message: `correo a ${to} con un enlace a ${pathname} en ${MAIL_DIR}`, timeout: 30_000 },
    )
    .toBe(true);
  return found;
}

/**
 * Espera el correo más reciente enviado a `to` con un enlace a `pathname` sin token (por
 * ejemplo, la invitación de una institución, que lleva a /app/invitations) y devuelve la ruta.
 */
export async function waitForEmailPath(to: string, pathname: string): Promise<string> {
  const recipient = new RegExp(`^To: ${escape(to)}$`, 'm');
  const link = new RegExp(`https?://[^\\s"<>]+?(${escape(pathname)})(?=[\\s"<>]|$)`, 'm');
  let found = '';
  await expect
    .poll(
      async () => {
        const match = (await messages())
          .reverse()
          .filter((message) => recipient.test(message))
          .map((message) => link.exec(message)?.[1])
          .find(Boolean);
        found = match ?? '';
        return found !== '';
      },
      { message: `correo a ${to} con un enlace a ${pathname} en ${MAIL_DIR}`, timeout: 30_000 },
    )
    .toBe(true);
  return found;
}
