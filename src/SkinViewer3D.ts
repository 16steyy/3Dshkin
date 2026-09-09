import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Skin3DLayerBuilder, type LayerRegion } from './Skin3DLayerBuilder.js';
import type { AnimationName, SkinModel, SkinViewerConfig } from './types.js';

const toArrayBuffer = (source: Uint8Array): ArrayBuffer => {
  const buffer = new ArrayBuffer(source.byteLength);
  new Uint8Array(buffer).set(source);
  return buffer;
};

export interface ViewerAnimation {
  update(root: THREE.Group, time: number, delta: number): void;
}

export class IdleAnimation implements ViewerAnimation {
  update(root: THREE.Group, time: number): void {
    const body = root.getObjectByName('body');
    if (body) body.rotation.y = Math.sin(time * 1.5) * 0.025;
  }
}

export class WalkingAnimation implements ViewerAnimation {
  update(root: THREE.Group, time: number, _delta = 0): void {
    const phase = time * 7;
    const leftLeg = root.getObjectByName('leftLeg');
    const rightLeg = root.getObjectByName('rightLeg');
    const leftArm = root.getObjectByName('leftArm');
    const rightArm = root.getObjectByName('rightArm');
    if (leftLeg) leftLeg.rotation.x = Math.sin(phase) * 0.65;
    if (rightLeg) rightLeg.rotation.x = Math.sin(phase + Math.PI) * 0.65;
    if (leftArm) leftArm.rotation.x = Math.sin(phase + Math.PI) * 0.45;
    if (rightArm) rightArm.rotation.x = Math.sin(phase) * 0.45;
  }
}

export class RunningAnimation extends WalkingAnimation {
  update(root: THREE.Group, time: number, delta: number): void {
    super.update(root, time * 1.35, delta);
  }
}

export class FlyingAnimation implements ViewerAnimation {
  update(root: THREE.Group, time: number): void {
    root.rotation.z = Math.sin(time * 1.5) * 0.08;
    for (const name of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg']) {
      const part = root.getObjectByName(name);
      if (part) part.rotation.x = -Math.PI / 2.2;
    }
  }
}

export class SkinViewer3D {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  private readonly container: HTMLElement;
  private readonly config: SkinViewerConfig;
  private readonly clock = new THREE.Clock();
  private readonly resizeObserver: ResizeObserver;
  private player = new THREE.Group();
  private cape?: THREE.Mesh;
  private elytra?: THREE.Group;
  private skinTexture?: THREE.Texture;
  private capeTexture?: THREE.Texture;
  private animation: ViewerAnimation | null = new IdleAnimation();
  private animationFrame = 0;
  private elapsed = 0;
  private disposed = false;

  constructor(container: HTMLElement, config: SkinViewerConfig = {}) {
    this.container = container;
    this.config = config;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(config.cameraFov ?? 35, 1, 0.1, 100);
    this.camera.position.set(8, 5, 12);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: config.background === 'transparent' || !config.background });
    this.renderer.setPixelRatio(config.pixelRatio ?? Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.container.appendChild(this.renderer.domElement);

    if (config.background && config.background !== 'transparent') this.scene.background = new THREE.Color(config.background);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x657080, 2.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(5, 10, 8);
    key.castShadow = true;
    this.scene.add(key);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 3.5, 0);
    this.controls.enablePan = config.orbit?.enablePan ?? false;
    this.controls.minPolarAngle = config.orbit?.minPolarAngle ?? 0.35;
    this.controls.maxPolarAngle = config.orbit?.maxPolarAngle ?? Math.PI - 0.35;
    this.controls.minDistance = config.orbit?.minDistance ?? 7;
    this.controls.maxDistance = config.orbit?.maxDistance ?? 25;
    this.controls.enabled = config.enableControls ?? true;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.animate();
  }

  async setSkin(source: string | Uint8Array, model: SkinModel = this.config.model ?? 'auto'): Promise<void> {
    const [texture, imageData] = await Promise.all([
      this.loadTexture(source),
      Skin3DLayerBuilder.imageDataFromSource(source),
    ]);
    if (this.disposed) {
      texture.dispose();
      return;
    }
    this.disposePlayer();
    this.skinTexture = texture;
    const resolvedModel = model === 'auto' ? this.detectModel(imageData) : model;
    this.player = this.createPlayer(texture, imageData, resolvedModel);
    this.scene.add(this.player);
  }

  async setCape(source?: string | Uint8Array): Promise<void> {
    if (this.cape) {
      this.cape.geometry.dispose();
      (this.cape.material as THREE.Material).dispose();
      this.cape.removeFromParent();
      this.cape = undefined;
    }
    this.capeTexture?.dispose();
    this.capeTexture = undefined;
    if (!source) return;
    this.capeTexture = await this.loadTexture(source);
    const geometry = new THREE.PlaneGeometry(2.5, 4, 8, 12);
    const material = new THREE.MeshStandardMaterial({ map: this.capeTexture, side: THREE.DoubleSide, transparent: true });
    this.cape = new THREE.Mesh(geometry, material);
    this.cape.position.set(0, 3.1, -0.8);
    this.cape.rotation.x = 0.12;
    this.player.add(this.cape);
  }

  setAnimation(animation: AnimationName): void {
    this.animation = animation === 'idle' ? new IdleAnimation()
      : animation === 'walk' ? new WalkingAnimation()
        : animation === 'run' ? new RunningAnimation()
          : animation === 'fly' ? new FlyingAnimation() : null;
  }

  setAnimationSpeed(speed: number): void {
    this.animationSpeed = Math.max(0, speed);
  }

  pause(): void { this.paused = true; }
  play(): void { this.paused = false; }

  resize(width = this.container.clientWidth, height = this.container.clientHeight): void {
    const nextWidth = width || this.config.width || 300;
    const nextHeight = height || this.config.height || 400;
    this.camera.aspect = nextWidth / nextHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(nextWidth, nextHeight, false);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.disposePlayer();
    this.skinTexture?.dispose();
    this.capeTexture?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private animationSpeed = 1;
  private paused = false;

  private animate = (): void => {
    if (this.disposed) return;
    const delta = this.clock.getDelta();
    if (!this.paused) {
      this.elapsed += delta * this.animationSpeed;
      this.animation?.update(this.player, this.elapsed, delta);
      this.updateCape(this.elapsed);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private updateCape(time: number): void {
    if (!this.cape) return;
    this.cape.rotation.x = 0.14 + Math.sin(time * 2.2) * 0.06;
    this.cape.rotation.z = Math.sin(time * 1.3) * 0.025;
    if (this.elytra) this.elytra.rotation.x = -0.12 + Math.sin(time * 1.8) * 0.08;
  }

  private createPlayer(texture: THREE.Texture, imageData: ImageData, model: Exclude<SkinModel, 'auto'>): THREE.Group {
    const root = new THREE.Group();
    root.position.y = 0.2;
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.82 });
    const layerMaterial = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, transparent: true, alphaTest: 0.05 });
    const armWidth = model === 'slim' ? 1.5 : 2;
    const head = this.createPart('head', [2, 2, 2], [0, 5.9, 0], material);
    const body = this.createPart('body', [2, 3, 1], [0, 3.4, 0], material);
    const leftArm = this.createPart('leftArm', [armWidth, 3, 1], [1.75, 3.4, 0], material);
    const rightArm = this.createPart('rightArm', [armWidth, 3, 1], [-1.75, 3.4, 0], material);
    const leftLeg = this.createPart('leftLeg', [1, 3, 1], [0.55, 0.35, 0], material);
    const rightLeg = this.createPart('rightLeg', [1, 3, 1], [-0.55, 0.35, 0], material);
    root.add(head, body, leftArm, rightArm, leftLeg, rightLeg);
    this.addLayer(head, imageData, { x: 32, y: 0, width: 8, height: 8 }, layerMaterial, 1.02);
    this.addLayer(body, imageData, { x: 16, y: 16, width: 8, height: 12 }, layerMaterial, 0.52);
    this.addLayer(leftArm, imageData, { x: 40, y: 16, width: model === 'slim' ? 3 : 4, height: 12 }, layerMaterial, 0.52);
    this.addLayer(rightArm, imageData, { x: 40, y: 16, width: model === 'slim' ? 3 : 4, height: 12 }, layerMaterial, 0.52);
    this.addLayer(leftLeg, imageData, { x: 0, y: 48, width: 4, height: 12 }, layerMaterial, 0.52);
    this.addLayer(rightLeg, imageData, { x: 0, y: 48, width: 4, height: 12 }, layerMaterial, 0.52);
    this.elytra = this.createElytra(layerMaterial);
    root.add(this.elytra);
    return root;
  }

  private createElytra(material: THREE.Material): THREE.Group {
    const wings = new THREE.Group();
    wings.name = 'elytra';
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.2, 1, 4), material);
      wing.position.set(side * 1.15, 4.1, -0.65);
      wing.rotation.y = side * 0.28;
      wing.rotation.x = 0.12;
      wings.add(wing);
    }
    return wings;
  }

  private addLayer(parent: THREE.Object3D, imageData: ImageData, region: LayerRegion, material: THREE.Material, offset: number): void {
    if (!this.config.enable3dLayers && this.config.enable3dLayers !== undefined) return;
    const geometry = Skin3DLayerBuilder.buildLayer(imageData, region, { thickness: this.config.layerThickness ?? 0.12, offset });
    if (!geometry.attributes.position) return;
    parent.add(new THREE.Mesh(geometry, material));
  }

  private createPart(name: string, size: [number, number, number], position: [number, number, number], material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private detectModel(imageData: ImageData): Exclude<SkinModel, 'auto'> {
    // Slim skins leave the outer arm slot transparent at x=54..55 in the 64px layout.
    for (let y = 16; y < 28; y += 1) {
      for (let x = 54; x < 56; x += 1) {
        if (imageData.data[(y * imageData.width + x) * 4 + 3] > 0) return 'classic';
      }
    }
    return 'slim';
  }

  private async loadTexture(source: string | Uint8Array): Promise<THREE.Texture> {
    const url = source instanceof Uint8Array
      ? URL.createObjectURL(new Blob([toArrayBuffer(source)]))
      : source;
    const texture = await new Promise<THREE.Texture>((resolve, reject) => {
      new THREE.TextureLoader().load(url, resolve, undefined, reject);
    });
    if (source instanceof Uint8Array) URL.revokeObjectURL(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    return texture;
  }

  private disposePlayer(): void {
    this.player.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) mesh.material.forEach((material) => material.dispose());
      else if (mesh.material) mesh.material.dispose();
    });
    this.player.removeFromParent();
  }
}
