import {
  type AnatomyViewer,
  type BrowserGltfParser,
  createCameraControls,
  QUALITY_PROFILES,
  type QualityName,
} from '@anatomy-lab/viewer-core';
import { GizmoHelper, GizmoViewport } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { type PerspectiveCamera, PCFShadowMap, type WebGLRenderer } from 'three';

export interface ViewerCanvasProps {
  viewer: AnatomyViewer;
  parser: BrowserGltfParser;
  /** Perfil vigente: fija el límite de densidad de píxeles (también si lo baja la calidad automática). */
  quality: QualityName;
  /** Cambiarlo recrea el contexto WebGL (solo tras un cambio de calidad del usuario). */
  antialias: boolean;
  /** Rótulos de los ejes X+, Y+ y Z+ (izquierda, superior y anterior). */
  axisLabels: [string, string, string];
  onAttached: (renderer: WebGLRenderer | null) => void;
}

/** Conecta el núcleo del visor con el lienzo de React Three Fiber. */
function ViewerBridge({
  viewer,
  parser,
  onAttached,
}: Omit<ViewerCanvasProps, 'quality' | 'antialias' | 'axisLabels'>) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    parser.setRenderer(gl);
    viewer.attach({
      renderer: gl,
      scene,
      camera: camera as PerspectiveCamera,
      domElement: gl.domElement,
      createControls: createCameraControls,
      devicePixelRatio: window.devicePixelRatio,
    });
    // Pintado bajo demanda: el núcleo avisa cuando cambia algo visible.
    const off = viewer.events.on('invalidate', () => invalidate());
    onAttached(gl);
    invalidate();
    return () => {
      off();
      viewer.detach();
      onAttached(null);
    };
  }, [viewer, parser, gl, scene, camera, invalidate, onAttached]);

  useFrame((_, delta) => {
    viewer.update(delta);
  });

  return null;
}

/**
 * Lienzo WebGL. Solo pinta cuando hace falta (frameloop «demand»): en reposo no consume GPU,
 * lo que alarga la batería en móviles. El gizmo indica la orientación anatómica.
 */
export function ViewerCanvas({
  viewer,
  parser,
  quality,
  antialias,
  axisLabels,
  onAttached,
}: ViewerCanvasProps) {
  return (
    <Canvas
      key={antialias ? 'antialias' : 'sin-antialias'}
      frameloop="demand"
      dpr={[1, QUALITY_PROFILES[quality].maxPixelRatio]}
      gl={{ antialias, powerPreference: 'high-performance' }}
      // Explícito: con un booleano, R3F fija PCFSoftShadowMap, que Three.js r187 ya no admite.
      shadows={{ enabled: QUALITY_PROFILES[quality].shadows, type: PCFShadowMap }}
      camera={{ fov: 45, near: 0.01, far: 100, position: [0, 0, 3] }}
      style={{ touchAction: 'none' }}
    >
      <ViewerBridge viewer={viewer} parser={parser} onAttached={onAttached} />
      <GizmoHelper alignment="bottom-right" margin={[64, 64]}>
        <GizmoViewport
          disabled
          labels={axisLabels}
          axisColors={['#f87171', '#4ade80', '#60a5fa']}
          labelColor="#0b1220"
        />
      </GizmoHelper>
    </Canvas>
  );
}
