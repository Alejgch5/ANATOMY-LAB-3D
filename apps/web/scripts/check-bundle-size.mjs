// Presupuesto de tamaño de la web de producción (Fase 10, rendimiento): lo que descarga la
// primera visita (el JavaScript de entrada, sus precargas y el CSS) y el fragmento del visor 3D,
// que solo se descarga al abrirlo. Tamaños en gzip, como los sirve Nginx. Medido el 22-12-2026:
// entrada 195 KiB, visor 306 KiB y 507 KiB de JavaScript en total; los límites dejan un margen
// de un 10 % para que crecer sea una decisión y no un accidente.
//
//   pnpm --filter @anatomy-lab/web build && pnpm --filter @anatomy-lab/web size
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const KIB = 1024;
const BUDGETS = {
  initial: 215 * KIB,
  viewer: 340 * KIB,
  totalJs: 560 * KIB,
};

const dist = join(import.meta.dirname, '..', 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const gzipped = (path) => gzipSync(readFileSync(join(dist, path)), { level: 9 }).length;

const initialFiles = [
  ...html.matchAll(/<script[^>]+src="\/(assets\/[^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/(assets\/[^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="\/(assets\/[^"]+\.css)"/g),
].map((match) => match[1]);
const scripts = readdirSync(join(dist, 'assets')).filter((name) => name.endsWith('.js'));
const viewer = scripts.filter((name) => name.startsWith('ViewerCanvas-'));

if (initialFiles.length === 0 || viewer.length !== 1) {
  console.error('No se reconoce la salida del build (¿falta `pnpm build`?).');
  process.exit(1);
}

const sizes = {
  initial: initialFiles.reduce((total, path) => total + gzipped(path), 0),
  viewer: gzipped(join('assets', viewer[0])),
  totalJs: scripts.reduce((total, name) => total + gzipped(join('assets', name)), 0),
};
const labels = {
  initial: `Primera visita (${initialFiles.join(', ')})`,
  viewer: `Visor 3D (${viewer[0]})`,
  totalJs: `JavaScript total (${scripts.length} archivos)`,
};

let failures = 0;
for (const [key, size] of Object.entries(sizes)) {
  const ok = size <= BUDGETS[key];
  failures += ok ? 0 : 1;
  const line = `${(size / KIB).toFixed(1)} KiB de ${BUDGETS[key] / KIB} KiB  ${labels[key]}`;
  console.log(`${ok ? 'ok   ' : 'FALLA'} ${line}`);
}
if (failures > 0) {
  console.error('La web supera su presupuesto de tamaño: reduce el fragmento o revisa el límite.');
  process.exit(1);
}
