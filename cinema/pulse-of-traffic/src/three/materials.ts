import * as THREE from 'three';
import {seeded} from '../film/easing';

export const GOLD = new THREE.Color('#efbd68');
export const CYAN = new THREE.Color('#62e6df');
export const INK = new THREE.Color('#05070c');

export function glowMaterial(color: THREE.ColorRepresentation, opacity = 1) {
  return new THREE.MeshBasicMaterial({color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false});
}

export function lineMaterial(color: THREE.ColorRepresentation, opacity = 1) {
  return new THREE.LineBasicMaterial({color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false});
}

export function obsidianMaterial(emissive = '#1a1209') {
  return new THREE.MeshStandardMaterial({color: '#080b12', metalness: 0.86, roughness: 0.28, emissive, emissiveIntensity: 0.18});
}

export function createParticleField(count: number, radius: number, seed = 42, color: THREE.ColorRepresentation = '#eac783') {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const theta = seeded(seed, i) * Math.PI * 2;
    const r = radius * Math.pow(seeded(seed + 9, i), 0.45);
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = (seeded(seed + 21, i) - 0.5) * radius * 0.65;
    positions[i * 3 + 2] = Math.sin(theta) * r;
    sizes[i] = 0.7 + seeded(seed + 33, i) * 2.2;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: {uTime: {value: 0}, uColor: {value: new THREE.Color(color)}, uOpacity: {value: 0.8}},
    vertexShader: `attribute float aSize; uniform float uTime; varying float vAlpha;
      void main(){ vec3 p=position; p.y+=sin(uTime*.35+position.x*.09)*.12;
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
      gl_PointSize=aSize*clamp(150./-mv.z,.4,3.); vAlpha=.45+.45*sin(uTime+position.z); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vAlpha;
      void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d)*vAlpha*uOpacity;
      gl_FragColor=vec4(uColor,a); }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Points(geometry, material);
}

export function makeLabel(text: string, color = '#f5deb1', size = 64, width = 768) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = `500 ${size}px "Noto Sans CJK SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, width / 2, 80);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({map: texture, transparent: true, depthWrite: false});
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width / 110, 160 / 110, 1);
  return sprite;
}

export function addStudioLights(scene: THREE.Scene, intensity = 1) {
  scene.add(new THREE.HemisphereLight('#59738e', '#080608', 0.55 * intensity));
  const key = new THREE.DirectionalLight('#ffd9a0', 2.2 * intensity);
  key.position.set(8, 14, 10);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#5bbdc9', 1.1 * intensity);
  rim.position.set(-12, 4, -8);
  scene.add(rim);
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    materials.forEach(material => {
      Object.values(material).forEach(value => { if (value instanceof THREE.Texture) value.dispose(); });
      material.dispose();
    });
  });
}
