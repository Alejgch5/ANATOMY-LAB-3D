import { type Box3, type PerspectiveCamera, Sphere, Vector3 } from 'three';

import type { CameraView } from '../types';

export interface LookAt {
  position: Vector3;
  target: Vector3;
}

/**
 * Lo que el gestor de cámara necesita de los controles (rotación, zoom y desplazamiento).
 * En la web lo implementa camera-controls; en las pruebas, un doble sin DOM.
 */
export interface ControlsAdapter {
  setLookAt(position: Vector3, target: Vector3, transition: boolean): Promise<unknown> | void;
  getLookAt(): LookAt;
  fitToBox(box: Box3, transition: boolean): Promise<unknown> | void;
  rotate(
    azimuthRadians: number,
    polarRadians: number,
    transition: boolean,
  ): Promise<unknown> | void;
  dolly(distance: number, transition: boolean): Promise<unknown> | void;
  setDistanceLimits(min: number, max: number): void;
  setEnabled(enabled: boolean): void;
  /** Avisa cuando la cámara cambia (para pintar bajo demanda). Devuelve la baja. */
  onChange(listener: () => void): () => void;
  /** Devuelve true si la cámara se movió en este fotograma. */
  update(delta: number): boolean;
  dispose(): void;
}

/** Dirección desde el centro del modelo hacia la cámara en cada vista (Y+ sup., Z+ ant., X+ izq.). */
export const VIEW_DIRECTIONS: Readonly<Record<CameraView, Vector3>> = {
  ANTERIOR: new Vector3(0, 0, 1),
  POSTERIOR: new Vector3(0, 0, -1),
  LEFT: new Vector3(1, 0, 0),
  RIGHT: new Vector3(-1, 0, 0),
  // Un ligero desvío hacia anterior evita la indeterminación del polo.
  SUPERIOR: new Vector3(0, 1, 0.001).normalize(),
  INFERIOR: new Vector3(0, -1, 0.001).normalize(),
};

const ROTATE_STEP = Math.PI / 18; // 10°
const DOLLY_FACTOR = 0.15;
const FIT_MARGIN = 1.15;

/** Posición y objetivo para ver la caja completa desde una vista anatómica. */
export function computeView(
  view: CameraView,
  box: Box3,
  verticalFovDegrees: number,
  aspect: number,
): { position: Vector3; target: Vector3; distance: number } {
  const sphere = box.getBoundingSphere(new Sphere());
  const vertical = (verticalFovDegrees * Math.PI) / 180;
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * aspect);
  const limiting = Math.min(vertical, horizontal);
  const radius = Math.max(sphere.radius, 1e-3);
  const distance = (radius / Math.sin(limiting / 2)) * FIT_MARGIN;
  const target = sphere.center.clone();
  const position = target.clone().addScaledVector(VIEW_DIRECTIONS[view], distance);
  return { position, target, distance };
}

export class CameraManager {
  private controls: ControlsAdapter | null = null;
  private lastDistance = 1;

  constructor(
    readonly camera: PerspectiveCamera,
    private reducedMotion = false,
  ) {}

  setControls(controls: ControlsAdapter | null): void {
    this.controls?.dispose();
    this.controls = controls;
  }

  get hasControls(): boolean {
    return this.controls !== null;
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
  }

  private get transition(): boolean {
    return !this.reducedMotion;
  }

  /** Ajusta planos de recorte y límites de zoom al tamaño del modelo. */
  adaptTo(box: Box3): void {
    if (box.isEmpty()) return;
    const radius = Math.max(box.getBoundingSphere(new Sphere()).radius, 1e-3);
    this.camera.near = radius * 0.01;
    this.camera.far = radius * 100;
    this.camera.updateProjectionMatrix();
    this.controls?.setDistanceLimits(radius * 0.05, radius * 10);
    this.lastDistance = radius * 2;
  }

  async setView(view: CameraView, box: Box3, transition = this.transition): Promise<void> {
    if (box.isEmpty()) return;
    const { position, target, distance } = computeView(
      view,
      box,
      this.camera.fov,
      this.camera.aspect || 1,
    );
    this.lastDistance = distance;
    if (this.controls) {
      await this.controls.setLookAt(position, target, transition && this.transition);
    } else {
      this.camera.position.copy(position);
      this.camera.lookAt(target);
      this.camera.updateMatrixWorld();
    }
  }

  async frame(box: Box3): Promise<void> {
    if (box.isEmpty()) return;
    await this.controls?.fitToBox(box, this.transition);
  }

  /** Posición actual (para conservarla si el lienzo se vuelve a crear). */
  saveView(): LookAt | null {
    return this.controls?.getLookAt() ?? null;
  }

  async restoreView(view: LookAt): Promise<void> {
    await this.controls?.setLookAt(view.position, view.target, false);
  }

  /** Giro horizontal inmediato (lo usa la medición de rendimiento). */
  orbit(azimuthRadians: number): void {
    void this.controls?.rotate(azimuthRadians, 0, false);
  }

  setEnabled(enabled: boolean): void {
    this.controls?.setEnabled(enabled);
  }

  onChange(listener: () => void): () => void {
    return this.controls?.onChange(listener) ?? (() => undefined);
  }

  /** Acerca (``direction`` = 1) o aleja (-1) un paso. Devuelve false si no hay controles. */
  zoom(direction: 1 | -1): boolean {
    if (!this.controls) return false;
    void this.controls.dolly(direction * this.lastDistance * DOLLY_FACTOR, this.transition);
    return true;
  }

  /** Teclado: flechas rotan, + y - acercan o alejan. Devuelve true si la tecla se usó. */
  handleKey(key: string): boolean {
    if (!this.controls) return false;
    const actions: Record<string, () => unknown> = {
      ArrowLeft: () => this.controls?.rotate(-ROTATE_STEP, 0, this.transition),
      ArrowRight: () => this.controls?.rotate(ROTATE_STEP, 0, this.transition),
      ArrowUp: () => this.controls?.rotate(0, -ROTATE_STEP, this.transition),
      ArrowDown: () => this.controls?.rotate(0, ROTATE_STEP, this.transition),
      '+': () => this.zoom(1),
      '=': () => this.zoom(1),
      '-': () => this.zoom(-1),
    };
    const action = actions[key];
    if (!action) return false;
    void action();
    return true;
  }

  setFov(fov: number): void {
    this.camera.fov = Math.min(75, Math.max(20, fov));
    this.camera.updateProjectionMatrix();
  }

  update(delta: number): boolean {
    return this.controls?.update(delta) ?? false;
  }

  dispose(): void {
    this.setControls(null);
  }
}
