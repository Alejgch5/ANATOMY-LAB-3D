/** Párrafos de un texto sin formato: una línea en blanco los separa (ADR 0029). */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}
