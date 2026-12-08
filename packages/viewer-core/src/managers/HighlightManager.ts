import type { HighlightStyle, MaterialStates } from '../materials';
import type { RelationCategory } from '../types';

export const SELECTED_STYLE: HighlightStyle = { color: '#2dd4bf', intensity: 0.55 };
export const HOVER_STYLE: HighlightStyle = { color: '#5eead4', intensity: 0.22 };
/** Colores de las estructuras comparadas (segunda, tercera... selección). */
export const COMPARE_STYLES: readonly HighlightStyle[] = [
  { color: '#f59e0b', intensity: 0.5 },
  { color: '#a78bfa', intensity: 0.5 },
  { color: '#fb7185', intensity: 0.5 },
];
export const RELATED_STYLES: Readonly<Record<RelationCategory, HighlightStyle>> = {
  FUNCTIONAL: { color: '#38bdf8', intensity: 0.45 },
  STRUCTURAL: { color: '#a3e635', intensity: 0.45 },
  TOPOGRAPHIC: { color: '#f472b6', intensity: 0.45 },
};

/**
 * Resaltado sin tocar los materiales originales. Prioridad: seleccionada > comparada >
 * bajo el puntero > relacionada. El color nunca es la única pista: la selección también
 * se muestra en el panel y se anuncia a los lectores de pantalla.
 */
export class HighlightManager {
  private selection: string[] = [];
  private hovered: string | null = null;
  private related = new Map<string, RelationCategory>();
  private highlighted = new Set<string>();

  constructor(private readonly materials: MaterialStates) {}

  setSelection(ids: readonly string[]): void {
    this.selection = [...ids];
    this.refresh();
  }

  setHovered(id: string | null): void {
    if (id === this.hovered) return;
    this.hovered = id;
    this.refresh();
  }

  setRelated(related: ReadonlyMap<string, RelationCategory>): void {
    this.related = new Map(related);
    this.refresh();
  }

  styleFor(id: string): HighlightStyle | null {
    const index = this.selection.indexOf(id);
    if (index === 0) return SELECTED_STYLE;
    if (index > 0) return COMPARE_STYLES[(index - 1) % COMPARE_STYLES.length] ?? SELECTED_STYLE;
    if (id === this.hovered) return HOVER_STYLE;
    const category = this.related.get(id);
    return category ? RELATED_STYLES[category] : null;
  }

  refresh(): void {
    const next = new Set<string>([...this.selection, ...this.related.keys()]);
    if (this.hovered) next.add(this.hovered);
    const touched = new Set([...this.highlighted, ...next]);
    for (const id of touched) this.materials.setHighlight(id, this.styleFor(id));
    this.materials.apply(touched);
    this.highlighted = next;
  }

  reset(): void {
    this.selection = [];
    this.hovered = null;
    this.related.clear();
    this.highlighted.clear();
  }
}
