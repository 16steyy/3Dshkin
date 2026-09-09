import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const toArrayBuffer = (source: Uint8Array): ArrayBuffer => {
  const buffer = new ArrayBuffer(source.byteLength);
  new Uint8Array(buffer).set(source);
  return buffer;
};

export interface LayerRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  pixelScale?: number;
}

export interface VoxelLayerOptions {
  thickness?: number;
  pixelScale?: number;
  offset?: number;
}

/** Builds one draw-call mesh from the opaque pixels of a 2D skin-layer region. */
export class Skin3DLayerBuilder {
  static async imageDataFromSource(source: string | Uint8Array): Promise<ImageData> {
    const image = new Image();
    const objectUrl = source instanceof Uint8Array
      ? URL.createObjectURL(new Blob([toArrayBuffer(source)]))
      : source;

    try {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error(`Unable to load skin source: ${objectUrl}`));
        image.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable');
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, canvas.width, canvas.height);
    } finally {
      if (source instanceof Uint8Array) URL.revokeObjectURL(objectUrl);
    }
  }

  static buildLayer(
    imageData: ImageData,
    region: LayerRegion,
    options: VoxelLayerOptions = {},
  ): THREE.BufferGeometry {
    const scale = options.pixelScale ?? region.pixelScale ?? 1 / 4;
    const thickness = options.thickness ?? 0.5;
    const offset = options.offset ?? 0;
    const geometries: THREE.BufferGeometry[] = [];
    const occupied = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= region.width || y >= region.height) return false;
      const pixelX = region.x + x;
      const pixelY = region.y + y;
      if (pixelX < 0 || pixelY < 0 || pixelX >= imageData.width || pixelY >= imageData.height) return false;
      return imageData.data[(pixelY * imageData.width + pixelX) * 4 + 3] > 0;
    };

    for (let y = 0; y < region.height; y += 1) {
      for (let x = 0; x < region.width; x += 1) {
        if (!occupied(x, y)) continue;
        geometries.push(this.createVoxel(x, y, region, scale, thickness, offset, {
          left: occupied(x - 1, y),
          right: occupied(x + 1, y),
          top: occupied(x, y - 1),
          bottom: occupied(x, y + 1),
        }));
      }
    }

    if (geometries.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(geometries, true);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) throw new Error('Unable to merge 3D skin-layer geometries');
    return merged;
  }

  private static createVoxel(
    x: number,
    y: number,
    region: LayerRegion,
    scale: number,
    thickness: number,
    offset: number,
    neighbors: { left: boolean; right: boolean; top: boolean; bottom: boolean },
  ): THREE.BufferGeometry {
    const minX = (x - region.width / 2) * scale;
    const maxX = minX + scale;
    const maxY = (region.height / 2 - y) * scale;
    const minY = maxY - scale;
    const minZ = offset;
    const maxZ = offset + thickness;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const addFace = (
      corners: number[][],
      normal: number[],
    ): void => {
      const faceUvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const base = positions.length / 3;
      for (let index = 0; index < 4; index += 1) {
        positions.push(...corners[index]);
        normals.push(...normal);
        uvs.push(...faceUvs[index]);
      }
      // Two triangles per visible face. Hidden side faces are never emitted.
      void base;
    };
    const indices: number[] = [];
    const face = (corners: number[][], normal: number[]): void => {
      const base = positions.length / 3;
      addFace(corners, normal);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    face([[minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ]], [0, 0, 1]);
    face([[maxX, minY, minZ], [minX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ]], [0, 0, -1]);
    if (!neighbors.left) face([[minX, minY, minZ], [minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ]], [-1, 0, 0]);
    if (!neighbors.right) face([[maxX, minY, maxZ], [maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ]], [1, 0, 0]);
    if (!neighbors.top) face([[minX, maxY, maxZ], [maxX, maxY, maxZ], [maxX, maxY, minZ], [minX, maxY, minZ]], [0, 1, 0]);
    if (!neighbors.bottom) face([[minX, minY, minZ], [maxX, minY, minZ], [maxX, minY, maxZ], [minX, minY, maxZ]], [0, -1, 0]);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    return geometry;
  }
}
