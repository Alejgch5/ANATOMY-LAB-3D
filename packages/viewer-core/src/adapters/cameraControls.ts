import CameraControls from 'camera-controls';
import {
  Box3,
  type Camera,
  Matrix4,
  type PerspectiveCamera,
  Quaternion,
  Raycaster,
  Sphere,
  Spherical,
  Vector2,
  Vector3,
  Vector4,
} from 'three';

import type { ControlsAdapter } from '../managers/CameraManager';

let installed = false;

function install(): void {
  if (installed) return;
  CameraControls.install({
    THREE: { Box3, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4 },
  });
  installed = true;
}

const CHANGE_EVENTS = ['update', 'control', 'controlstart', 'transitionstart', 'wake'] as const;

/**
 * Rotación, zoom y desplazamiento con camera-controls: arrastrar gira, rueda o pellizco
 * acercan (hacia el cursor), botón derecho o dos dedos desplazan.
 */
export function createCameraControls(camera: Camera, domElement: HTMLElement): ControlsAdapter {
  install();
  const controls = new CameraControls(camera as PerspectiveCamera, domElement);
  controls.dollyToCursor = true;
  controls.smoothTime = 0.2;
  return {
    setLookAt: (position, target, transition) =>
      controls.setLookAt(
        position.x,
        position.y,
        position.z,
        target.x,
        target.y,
        target.z,
        transition,
      ),
    getLookAt: () => ({
      position: controls.getPosition(new Vector3(), true),
      target: controls.getTarget(new Vector3(), true),
    }),
    fitToBox: (box, transition) =>
      controls.fitToBox(box, transition, {
        paddingTop: 0.1,
        paddingBottom: 0.1,
        paddingLeft: 0.1,
        paddingRight: 0.1,
      }),
    rotate: (azimuth, polar, transition) => controls.rotate(azimuth, polar, transition),
    dolly: (distance, transition) => controls.dolly(distance, transition),
    setDistanceLimits: (min, max) => {
      controls.minDistance = min;
      controls.maxDistance = max;
    },
    setEnabled: (enabled) => {
      controls.enabled = enabled;
    },
    onChange: (listener) => {
      for (const type of CHANGE_EVENTS) controls.addEventListener(type, listener);
      return () => {
        for (const type of CHANGE_EVENTS) controls.removeEventListener(type, listener);
      };
    },
    update: (delta) => controls.update(delta),
    dispose: () => controls.dispose(),
  };
}
