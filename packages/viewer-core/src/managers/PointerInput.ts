import { Vector2 } from 'three';

/** Desplazamiento máximo (px) entre pulsar y soltar para considerarlo un clic y no un giro. */
export const CLICK_TOLERANCE_PX = 5;
/**
 * Lo mismo con el dedo, que tiembla más que el ratón (pantallas táctiles y app móvil). Android
 * usa 8 dp por defecto para distinguir un toque de un desplazamiento (``touch slop``); en una
 * WebView 1 px de CSS equivale a 1 dp, así que 10 px deja un pequeño margen sobre ese valor.
 */
export const TOUCH_CLICK_TOLERANCE_PX = 10;

export interface PointerInputHandlers {
  /** Clic sin arrastre; ``additive`` con Ctrl, Cmd o Mayús. */
  click(ndc: Vector2, additive: boolean): void;
  /** Ratón sobre el lienzo (null al salir). */
  hover(ndc: Vector2 | null): void;
  doubleClick(ndc: Vector2): void;
  /** Si devuelve true, se ignoran clics y paso del ratón (p. ej., durante una medición). */
  blocked(): boolean;
}

interface PressState {
  id: number;
  x: number;
  y: number;
  tolerance: number;
  moved: boolean;
}

/**
 * Distingue clic de arrastre (el arrastre gira la cámara) y gestos de varios dedos, y
 * convierte el puntero a coordenadas normalizadas (-1 a 1) para el raycasting.
 */
export class PointerInput {
  private press: PressState | null = null;
  private readonly active = new Set<number>();

  constructor(
    private readonly element: HTMLElement,
    private readonly handlers: PointerInputHandlers,
  ) {
    element.addEventListener('pointerdown', this.onDown);
    element.addEventListener('pointermove', this.onMove);
    element.addEventListener('pointerup', this.onUp);
    element.addEventListener('pointercancel', this.onEnd);
    element.addEventListener('pointerleave', this.onEnd);
    element.addEventListener('dblclick', this.onDoubleClick);
  }

  /** Descarta el clic en curso (p. ej., lo recibió el gizmo de orientación). */
  cancel(): void {
    this.press = null;
  }

  dispose(): void {
    this.element.removeEventListener('pointerdown', this.onDown);
    this.element.removeEventListener('pointermove', this.onMove);
    this.element.removeEventListener('pointerup', this.onUp);
    this.element.removeEventListener('pointercancel', this.onEnd);
    this.element.removeEventListener('pointerleave', this.onEnd);
    this.element.removeEventListener('dblclick', this.onDoubleClick);
    this.press = null;
    this.active.clear();
  }

  toNdc(event: Pick<MouseEvent, 'clientX' | 'clientY'>): Vector2 | null {
    const rect = this.element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return new Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private readonly onDown = (event: PointerEvent): void => {
    this.active.add(event.pointerId);
    if (this.active.size > 1) {
      if (this.press) this.press.moved = true; // gesto con varios dedos: no es un clic
      return;
    }
    if (event.button !== 0) return;
    const tolerance = event.pointerType === 'touch' ? TOUCH_CLICK_TOLERANCE_PX : CLICK_TOLERANCE_PX;
    this.press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      tolerance,
      moved: false,
    };
  };

  private readonly onMove = (event: PointerEvent): void => {
    const press = this.press;
    if (press && press.id === event.pointerId) {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > press.tolerance) {
        press.moved = true;
      }
      return; // arrastrando: los controles giran la cámara
    }
    if (event.pointerType !== 'mouse' || this.active.size > 0 || this.handlers.blocked()) return;
    const ndc = this.toNdc(event);
    if (ndc) this.handlers.hover(ndc);
  };

  private readonly onUp = (event: PointerEvent): void => {
    this.active.delete(event.pointerId);
    const press = this.press;
    if (!press || press.id !== event.pointerId) return;
    this.press = null;
    if (press.moved || this.handlers.blocked()) return;
    const ndc = this.toNdc(event);
    if (ndc) this.handlers.click(ndc, event.ctrlKey || event.metaKey || event.shiftKey);
  };

  private readonly onEnd = (event: PointerEvent): void => {
    this.active.delete(event.pointerId);
    if (this.press?.id === event.pointerId) this.press = null;
    if (event.pointerType === 'mouse') this.handlers.hover(null);
  };

  private readonly onDoubleClick = (event: MouseEvent): void => {
    if (this.handlers.blocked()) return;
    const ndc = this.toNdc(event);
    if (ndc) this.handlers.doubleClick(ndc);
  };
}
