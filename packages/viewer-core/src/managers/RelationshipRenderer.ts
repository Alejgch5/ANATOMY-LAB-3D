import { BufferGeometry, Group, Line, LineBasicMaterial } from 'three';

import { isLine } from '../three-utils';

import type { RelatedItem, RelationCategory } from '../types';
import { type HighlightManager, RELATED_STYLES } from './HighlightManager';
import type { ModelRegistry } from './ModelRegistry';

/**
 * Relaciones anatómicas en el modelo: resalta las estructuras relacionadas con el color de
 * su categoría y dibuja una guía desde la estructura de origen. Los datos de relaciones
 * llegan de la API (integración en la Fase 4).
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
    const origin = this.registry.center(sourceId);
    if (origin) {
      for (const item of present) {
        const target = this.registry.center(item.structureId);
        if (!target) continue;
        const material = new LineBasicMaterial({
          color: RELATED_STYLES[item.category].color,
          depthTest: false,
          transparent: true,
          opacity: 0.85,
        });
        const line = new Line(new BufferGeometry().setFromPoints([origin, target]), material);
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
