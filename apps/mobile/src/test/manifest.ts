/** Manifiesto FICTICIO de un modelo 3D (forma exacta del contrato OpenAPI). */
import type { AssetManifest } from '@anatomy-lab/api-client';

export const ASSET_ID = '20000000-0000-4000-8000-000000000001';
export const MUSCLE_ID = '10000000-0000-4000-8000-000000000001';
export const NERVE_ID = '10000000-0000-4000-8000-000000000003';

export const GLB_LOW = 'glb-bajo-ficticio';
export const GLB_MEDIUM = 'glb-medio-ficticio-más-grande';

// SHA-256 de los contenidos anteriores (calculados con node:crypto en las pruebas).
export function manifest(sha: Record<string, string | null> = {}): AssetManifest {
  return {
    manifest_version: 1,
    asset: {
      id: ASSET_ID,
      title: '[FICTICIO] Modelo de ejemplo',
      version: '1.0.0',
      region: 'upper-limb',
      layer: null,
      lods: ['LOW', 'MEDIUM', 'HIGH'],
      files: [
        {
          lod: 'HIGH',
          format: 'GLB',
          url: '/dev-assets/ficticio/high.glb',
          size_bytes: 300,
          checksum_sha256: null,
          compression: 'draco',
        },
        {
          lod: 'LOW',
          format: 'GLB',
          url: '/dev-assets/ficticio/low.glb',
          size_bytes: 17,
          checksum_sha256: sha.LOW ?? null,
          compression: 'draco',
        },
        {
          lod: 'MEDIUM',
          format: 'GLB',
          url: '/dev-assets/ficticio/medium.glb',
          size_bytes: 30,
          checksum_sha256: sha.MEDIUM ?? null,
          compression: 'draco',
        },
      ],
    },
    provenance: {
      code: 'PRV-FIC',
      license: 'CC BY 4.0',
      license_url: null,
      attribution: '[FICTICIO] Autoría de ejemplo',
    },
    nodes: [
      {
        node: 'nodo_musculo',
        structure_id: MUSCLE_ID,
        structure_code: 'FIC-001',
        structure_version: 1,
        name: {
          es: '[FICTICIO] Músculo de ejemplo A',
          en: '[FICTITIOUS] Example muscle A',
          la: '',
        },
        type: 'MUSCLE',
        layer: 'MUSCLES',
        laterality: 'LEFT',
        systems: ['muscular'],
        regions: ['arm'],
      },
    ],
    is_fictitious: true,
  };
}
