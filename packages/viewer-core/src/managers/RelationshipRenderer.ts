import { BufferGeometry, Group, Line, LineBasicMaterial, type Vector3 } from 'three';

import { isLine } from '../three-utils';

import type { RelatedItem, RelationCategory } from '../types';
import { type HighlightManager, RELATED_STYLES } from './HighlightManager';
import type { InstanceAnchor, ModelRegistry } from './ModelRegistry';

const SIDES = new Set(['LEFT', 'RIGHT']);

/**
 * Pares de puntos para las guías entre dos estructuras con una o varias instancias. Cada
 * instancia de la relacionada se une con la del mismo lado de la de origen (izquierda con
 * izquierda); si no tiene lado o el origen no lo tiene, con la instancia de origen más
 * cercana. Así una estructura par no traza la guía por el plano medio.
 */
export function guideSegments(
  origins: readonly InstanceAnchor[],
  targets: readonly InstanceAnchor[],
): [Vector3, Vector3][] {
  if (origins.length === 0) return [];
  return targets.map((target) => {
    const sameSide = SIDES.has(target.laterality)
      ? origins.filter((origin) => origin.laterality === target.laterality)
      : [];
    const candidates = sameSide.length > 0 ? sameSide : origins;
    const nearest = candidates.reduce((best, origin) =>
      origin.center.distanceToSquared(target.center) < best.center.distanceToSquared(target.center)
        ? origin
        : best,
    );
    return [nearest.center, target.center];
  });
}

/**
 * Relaciones anatómicas en el modelo: resalta las estructuras relacionadas con el color de
 * su categoría y dibuja una guía desde la estructura de origen, instancia a instancia. Los
 * datos de relaciones llegan de la API (ficha del panel derecho, Fase 4).
 */
export class RelationshipRenderer {
  readonly group = new Group();

  constructor(
    private readonly registry: ModelRegistry,
    private readonly highlight: HighlightManager,
  ) {
    this.group.name = 'anatomy-relations';
  }

  /** Devuelve cuántas relacionadas están en el modelo cargado. */
  show(sourceId: string, items: readonly RelatedItem[]): number {
    this.clearLines();
    const present = items.filter(
      (item) => item.structureId !== sourceId && this.registry.has(item.structureId),
    );
    const related = new Map<string, RelationCategory>(
      present.map((item) => [item.structureId, item.category]),
    );
    this.highlight.setRelated(related);
    const origins = this.registry.instanceAnchors(sourceId);
    for (const item of present) {
      for (const [from, to] of guideSegments(
        origins,
        this.registry.instanceAnchors(item.structureId),
      )) {
        const material = new LineBasicMaterial({
          color: RELATED_STYLES[item.category].color,
          depthTest: false,
          transparent: true,
          opacity: 0.85,
        });
        const line = new Line(new BufferGeometry().setFromPoints([from, to]), material);
        line.renderOrder = 999;
        line.userData.structureId = item.structureId;
        this.group.add(line);
      }
    }
    return present.length;
  }

  clear(): void {
    this.clearLines();
    this.highlight.setRelated(new Map());
  }

  private clearLines(): void {
    for (const child of [...this.group.children]) {
      if (isLine(child)) {
        child.geometry.dispose();
        (child.material as LineBasicMaterial).dispose();
      }
      this.group.remove(child);
    }
  }
}
