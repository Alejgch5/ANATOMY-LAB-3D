import {
  type Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Scene,
  Sphere,
  Vector3,
} from 'three';

import type { QualityProfile } from '../quality';

/** Iluminación neutra para estudiar formas: hemisférica + luz principal + luz de relleno. */
export class LightingManager {
  readonly group = new Group();
  readonly hemisphere = new HemisphereLight('#eef4ff', '#1c2433', 1.4);
  readonly key = new DirectionalLight('#ffffff', 2.4);
  readonly fill = new DirectionalLight('#cbd8ff', 0.8);

  constructor() {
    this.group.name = 'anatomy-lights';
    this.key.position.set(2, 4, 3);
    this.key.shadow.bias = -0.0005;
    this.fill.position.set(-3, 1, -2);
    this.group.add(this.hemisphere, this.key, this.fill, this.key.target);
  }

  attach(scene: Scene): void {
    scene.add(this.group);
  }

  detach(): void {
    this.group.removeFromParent();
  }

  applyQuality(profile: QualityProfile): void {
    this.key.castShadow = profile.shadows;
    this.key.shadow.mapSize.set(2048, 2048);
  }

  /** Coloca las luces y la cámara de sombras según el tamaño del modelo. */
  fitTo(box: Box3): void {
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new Sphere());
    const radius = Math.max(sphere.radius, 1e-3);
    this.key.target.position.copy(sphere.center);
    this.key.position
      .copy(sphere.center)
      .add(new Vector3(2, 4, 3).normalize().multiplyScalar(radius * 3));
    this.fill.position
      .copy(sphere.center)
      .add(new Vector3(-3, 1, -2).normalize().multiplyScalar(radius * 3));
    const shadow = this.key.shadow.camera;
    shadow.left = shadow.bottom = -radius * 1.5;
    shadow.right = shadow.top = radius * 1.5;
    shadow.near = radius * 0.5;
    shadow.far = radius * 6;
    shadow.updateProjectionMatrix();
    this.key.shadow.normalBias = radius * 0.01; // evita el «acné» de las autosombras
  }

  dispose(): void {
    this.key.shadow.map?.dispose();
    this.detach();
  }
}
