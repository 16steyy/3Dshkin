import { useEffect, useRef } from 'react';
import type { CSSProperties, FC, RefObject } from 'react';
import { SkinViewer3D } from './SkinViewer3D.js';
import type { AnimationName, SkinModel } from './types.js';

export interface ReactSkinViewerProps {
  skin: string | Uint8Array;
  cape?: string | Uint8Array;
  model?: SkinModel;
  width?: number;
  height?: number;
  enable3dLayers?: boolean;
  layerThickness?: number;
  enableControls?: boolean;
  animation?: AnimationName;
  className?: string;
  style?: CSSProperties;
  onReady?: (viewer: SkinViewer3D) => void;
}

export function useSkinViewer(
  containerRef: RefObject<HTMLDivElement | null>,
  props: Pick<ReactSkinViewerProps, 'skin' | 'cape' | 'model' | 'width' | 'height' | 'enable3dLayers' | 'layerThickness' | 'enableControls' | 'animation' | 'onReady'>,
): RefObject<SkinViewer3D | null> {
  const viewerRef = useRef<SkinViewer3D | null>(null);
  const { skin, cape, model, width, height, enable3dLayers, layerThickness, enableControls, animation, onReady } = props;

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const viewer = new SkinViewer3D(containerRef.current, { width, height, model, enable3dLayers, layerThickness, enableControls });
    viewerRef.current = viewer;
    onReady?.(viewer);
    void viewer.setSkin(skin, model).then(() => viewer.setCape(cape));
    viewer.setAnimation(animation ?? null);
    return () => {
      viewer.dispose();
      viewerRef.current = null;
    };
  }, [containerRef, width, height, enable3dLayers, layerThickness, enableControls]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    void viewer.setSkin(skin, model).then(() => viewer.setCape(cape));
  }, [skin, cape, model]);

  useEffect(() => {
    viewerRef.current?.setAnimation(animation ?? null);
  }, [animation]);

  return viewerRef;
}

export const ReactSkinViewer: FC<ReactSkinViewerProps> = (props) => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSkinViewer(containerRef, props);

  return <div ref={containerRef} className={props.className} style={{ width: props.width ?? 300, height: props.height ?? 400, ...props.style }} />;
};
