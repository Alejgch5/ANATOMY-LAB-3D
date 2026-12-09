import { Box3, Group, type Object3D, type Scene } from 'three';

/** Raíz de la escena anatómica: un grupo por modelo cargado. */
export class SceneManager {
  readonly root = new Group();
  private current: Object3D | null = null;

  constructor() {
    this.root.name = 'anatomy-root';
  }

  attach(scene: Scene): void {
    scene.add(this.root);
  }

  detach(): void {
    this.root.removeFromParent();
  }

  get model(): Object3D | null {
    return this.current;
  }

  /** Sustituye el modelo visible; el anterior no se libera (puede seguir en caché). */
  setModel(model: Object3D): void {
    if (this.current) this.root.remove(this.current);
    this.root.add(model);
    this.current = model;
    this.root.updateMatrixWorld(true);
  }

  clear(): void {
    if (this.current) this.root.remove(this.current);
    this.current = null;
  }

  /** Caja del modelo completo (vacía si no hay modelo). */
  modelBox(): Box3 {
    return this.current ? new Box3().setFromObject(this.current) : new Box3();
  }
}
