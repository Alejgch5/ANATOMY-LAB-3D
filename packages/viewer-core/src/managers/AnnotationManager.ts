import { type Camera, type Plane, Vector3 } from 'three';

import type { LabelsMode, Locale } from '../types';
import type { ModelRegistry } from './ModelRegistry';
import type { VisibilityController } from './VisibilityController';

export interface LabelPosition {
  /** Único por etiqueta: estructura e instancia (las estructuras pares tienen dos). */
  key: string;
  structureId: string;
  text: string;
  /** Píxeles CSS desde la esquina superior izquierda del lienzo. */
  x: number;
  y: number;
  visible: boolean;
}

/** Tamaño aproximado de una etiqueta para evitar solapes (px). */
const CHAR_WIDTH = 6.5;
const LABEL_PADDING = 12;
const LABEL_HEIGHT = 20;

function overlaps(a: LabelPosition, b: LabelPosition): boolean {
  const width = (a.text.length + b.text.length) * (CHAR_WIDTH / 2) + LABEL_PADDING;
  return Math.abs(a.x - b.x) < width && Math.abs(a.y - b.y) < LABEL_HEIGHT;
}

/**
 * Etiquetas ancladas al centro de cada instancia de una estructura (la izquierda y la
 * derecha por separado). Calcula posiciones en pantalla; el dibujo lo hace la interfaz
 * (HTML accesible), fuera de WebGL. Oculta las de la parte recortada por un plano y, con
 * todas las etiquetas activas, las que se solaparían con otra más cercana a la cámara.
 */
export class AnnotationManager {
  private mode: LabelsMode = 'selection';
  private locale: Locale = 'es';
  private readonly anchors = new Map<string, Vector3[]>();

  constructor(
    private readonly registry: ModelRegistry,
    private readonly visibility: VisibilityController,
    private readonly selection: () => readonly string[],
    private readonly planes: () => readonly Plane[] = () => [],
  ) {}

  rebuildAnchors(): void {
    this.anchors.clear();
    for (const id of this.registry.ids()) {
      const centers = this.registry.instanceCenters(id);
      if (centers.length > 0) this.anchors.set(id, centers);
    }
  }

  setMode(mode: LabelsMode): void {
    this.mode = mode;
  }

  setLocale(locale: Locale): void {
    this.locale = locale;
  }

  textFor(id: string): string {
    const entry = this.registry.entry(id);
    if (!entry) return '';
    return entry.name[this.locale] || entry.name.es || entry.code;
  }

  positions(camera: Camera, width: number, height: number): LabelPosition[] {
    const ids =
      this.mode === 'none' ? [] : this.mode === 'all' ? this.registry.ids() : [...this.selection()];
    const planes = this.planes();
    const projected = new Vector3();
    const labels: { label: LabelPosition; depth: number }[] = [];
    for (const id of ids) {
      const visible = this.visibility.isStructureVisible(id);
      const text = this.textFor(id);
      (this.anchors.get(id) ?? []).forEach((anchor, index) => {
        projected.copy(anchor).project(camera);
        const onScreen =
          projected.z > -1 &&
          projected.z < 1 &&
          Math.abs(projected.x) <= 1 &&
          Math.abs(projected.y) <= 1;
        const clipped = planes.some((plane) => plane.distanceToPoint(anchor) < 0);
        labels.push({
          depth: projected.z,
          label: {
            key: `${id}:${index}`,
            structureId: id,
            text,
            x: ((projected.x + 1) / 2) * width,
            y: ((1 - projected.y) / 2) * height,
            visible: visible && onScreen && !clipped,
          },
        });
      });
    }
    if (this.mode === 'all') {
      // Las más cercanas a la cámara tienen prioridad.
      const placed: LabelPosition[] = [];
      for (const { label } of [...labels].sort((a, b) => a.depth - b.depth)) {
        if (!label.visible) continue;
        if (placed.some((other) => overlaps(label, other))) label.visible = false;
        else placed.push(label);
      }
    }
    return labels.map(({ label }) => label);
  }
}
