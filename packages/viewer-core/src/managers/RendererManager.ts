import { ACESFilmicToneMapping, Color, type Scene, SRGBColorSpace, type ToneMapping } from 'three';

import type { MetricsCollector, RendererStats } from '../metrics';
import type { QualityProfile } from '../quality';

/** Fondo oscuro del visor en ambos temas (sección 3 del documento maestro). */
export const VIEWER_BACKGROUND = '#0b1220';

/**
 * Firma de WebGLRenderer.debug.onShaderError. Three.js entrega el WebGLProgram nativo de
 * WebGL, pero @types/three lo declara con su propia clase WebGLProgram: con ``never`` la
 * firma es compatible con ambas.
 */
export type ShaderErrorHandler = (
  gl: WebGLRenderingContext,
  program: never,
  ...shaders: never[]
) => void;

/** Lo que el gestor usa del renderer de Three.js (en las pruebas, un doble). */
export interface RendererLike {
  setPixelRatio(value: number): void;
  shadowMap: { enabled: boolean };
  localClippingEnabled: boolean;
  toneMapping: ToneMapping;
  toneMappingExposure: number;
  /** ColorSpace de Three.js (WebGLRenderer lo declara como texto). */
  outputColorSpace: string;
  info: {
    autoReset: boolean;
    reset(): void;
    render: { calls: number; triangles: number };
    memory: { geometries: number; textures: number };
  };
  domElement: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'>;
  debug?: { onShaderError: ShaderErrorHandler | null };
}

export class RendererManager {
  private renderer: RendererLike | null = null;
  private readonly onLost = (event: Event) => {
    event.preventDefault(); // permite que el navegador restaure el contexto
    this.metrics.recordRenderError('context-lost');
  };

  constructor(private readonly metrics: MetricsCollector) {}

  attach(renderer: RendererLike, scene: Scene): void {
    this.renderer = renderer;
    renderer.localClippingEnabled = true; // planos de corte por material
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.outputColorSpace = SRGBColorSpace;
    // Las estadísticas suman todas las pasadas del fotograma (modelo y gizmo).
    renderer.info.autoReset = false;
    scene.background = new Color(VIEWER_BACKGROUND);
    renderer.domElement.addEventListener('webglcontextlost', this.onLost);
    if (renderer.debug) {
      // Cuenta los errores de shader (errores de renderizado) sin perder el diagnóstico.
      renderer.debug.onShaderError = (gl, program) => {
        this.metrics.recordRenderError('error');
        console.error('Visor 3D: error al compilar un shader.', gl.getProgramInfoLog(program));
      };
    }
  }

  /** Llamar al principio de cada fotograma. */
  beginFrame(): void {
    this.renderer?.info.reset();
  }

  detach(): void {
    if (this.renderer) this.renderer.info.autoReset = true;
    this.renderer?.domElement.removeEventListener('webglcontextlost', this.onLost);
    if (this.renderer?.debug) this.renderer.debug.onShaderError = null;
    this.renderer = null;
  }

  applyQuality(profile: QualityProfile, devicePixelRatio: number): void {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, profile.maxPixelRatio));
    this.renderer.shadowMap.enabled = profile.shadows;
  }

  stats(): RendererStats {
    const info = this.renderer?.info;
    return {
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      geometries: info?.memory.geometries ?? 0,
      textures: info?.memory.textures ?? 0,
    };
  }
}
