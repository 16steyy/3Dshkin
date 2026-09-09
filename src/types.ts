import type * as THREE from 'three';

export type SkinModel = 'classic' | 'slim' | 'auto';
export type SkinVariant = '64x64' | '64x32';
export type AnimationName = 'idle' | 'walk' | 'run' | 'fly' | null;
export type Background = 'transparent' | THREE.ColorRepresentation;

export interface LayerOptions {
  enabled: boolean;
  thickness: number;
}

export interface SkinViewerOptions {
  width?: number;
  height?: number;
  model?: SkinModel;
  enable3dLayers?: boolean;
  layerThickness?: number;
  enableControls?: boolean;
  background?: Background;
  pixelRatio?: number;
  cameraFov?: number;
}

export interface OrbitOptions {
  minPolarAngle?: number;
  maxPolarAngle?: number;
  minDistance?: number;
  maxDistance?: number;
  enablePan?: boolean;
}

export interface SkinViewerConfig extends SkinViewerOptions {
  orbit?: OrbitOptions;
}

export interface SkinPartGeometry {
  name: string;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
}

export interface SkinSource {
  skin: string | Uint8Array;
  cape?: string | Uint8Array;
}
