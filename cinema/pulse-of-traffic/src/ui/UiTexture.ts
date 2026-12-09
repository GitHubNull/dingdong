import * as THREE from 'three';

export function createUiTexture(width = 1536, height = 864) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return {
    canvas,
    context,
    texture,
    commit() { texture.needsUpdate = true; },
    dispose() { texture.dispose(); },
  };
}
