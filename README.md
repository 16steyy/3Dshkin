# Minecraft Skin Viewer 3D

TypeScript library for rendering Minecraft skins with Three.js, React, and voxelized 3D skin layers. The package is browser-side: it requires WebGL, `Canvas2D`, `Image`, and `ResizeObserver`.

## Features

- `classic` and `slim` player models, plus `auto` detection.
- 64x64 skins and legacy 64x32 sources.
- Volumetric hat, jacket, sleeve, and pants layers.
- Alpha-pixel voxelization with inner-face culling.
- One merged `BufferGeometry` per generated body-layer mesh.
- OrbitControls, transparent or colored background, hemisphere and directional lighting.
- Idle, walking, running, and flying animations.
- Cape and animated Elytra meshes.
- URL strings and `Uint8Array` image sources.
- Explicit `dispose()` cleanup for Three.js and browser resources.

## Install

```bash
npm install three react
```

For local development, run `npm install`, then `npm run check` or `npm run build`.

## Public Exports

```ts
import {
  ReactSkinViewer,
  Skin3DLayerBuilder,
  SkinViewer3D,
  WalkingAnimation,
} from './src/index.js';
```

The `.js` suffix is intentional. It is valid ESM syntax and is resolved to the TypeScript source by the included `moduleResolution: "Bundler"` configuration.

## React

```tsx
import { ReactSkinViewer } from 'minecraft-skin-viewer-3d';

export function SkinPreview({ skin }: { skin: string }) {
  return (
    <ReactSkinViewer
      skin={skin}
      model="auto"
      enable3dLayers
      layerThickness={0.5}
      animation="walk"
      width={300}
      height={400}
    />
  );
}
```

The component creates the viewer after mounting, updates skin/cape/animation without replacing the container, and calls `dispose()` on unmount.

For imperative access, use the hook:

```tsx
const viewerRef = useSkinViewer(containerRef, {
  skin,
  model: 'auto',
  animation: 'idle',
});

viewerRef.current?.setAnimationSpeed(1.5);
```

## Core API

```ts
const viewer = new SkinViewer3D(container, {
  model: 'slim',
  enable3dLayers: true,
  layerThickness: 0.5,
  enableControls: true,
  background: 0x20242b,
});

await viewer.setSkin('/skins/player.png');
await viewer.setCape('/skins/cape.png');
viewer.setAnimation('idle');
viewer.setAnimationSpeed(1.2);

viewer.dispose();
```

### Viewer options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `model` | `'classic' \| 'slim' \| 'auto'` | `'auto'` | Player arm width and model detection. |
| `enable3dLayers` | `boolean` | `true` | Enables generated volumetric skin layers. |
| `layerThickness` | `number` | `0.12` | Layer extrusion depth in viewer units. |
| `enableControls` | `boolean` | `true` | Enables mouse/touch orbit controls. |
| `background` | `'transparent' \| ColorRepresentation` | transparent | Canvas background. |
| `pixelRatio` | `number` | `min(devicePixelRatio, 2)` | Rendering resolution multiplier. |

## 3D Layer Builder

`Skin3DLayerBuilder.buildLayer()` accepts `ImageData` and a rectangle in skin pixels:

```ts
const geometry = Skin3DLayerBuilder.buildLayer(imageData, {
  x: 32,
  y: 0,
  width: 8,
  height: 8,
}, {
  thickness: 0.5,
  pixelScale: 0.25,
});

const mesh = new THREE.Mesh(
  geometry,
  new THREE.MeshStandardMaterial({ map: skinTexture, transparent: true }),
);
scene.add(mesh);
```

Pixels with `alpha === 0` are ignored. For every opaque pixel, the builder emits front and back faces and emits a side face only when the corresponding neighbor is empty. All voxel geometries are merged into one geometry before returning.

Use `Skin3DLayerBuilder.imageDataFromSource()` when the source is a URL or `Uint8Array`:

```ts
const imageData = await Skin3DLayerBuilder.imageDataFromSource(binarySkin);
```

## Animation Control

```ts
viewer.setAnimation('walk');
viewer.setAnimationSpeed(0.75);
viewer.pause();
viewer.play();
viewer.setAnimation(null);
```

The animation classes are exported individually when custom composition is needed: `IdleAnimation`, `WalkingAnimation`, `RunningAnimation`, and `FlyingAnimation`.

## Resource Management

`SkinViewer3D.dispose()` stops the render loop, disconnects resize observers, disposes OrbitControls, textures, geometries, materials, and the WebGL renderer, and removes the canvas. The React component invokes it automatically during unmount. Do not reuse a disposed viewer; create a new instance instead.


(README временно написан ии-агентом)