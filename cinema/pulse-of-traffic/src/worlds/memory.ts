import * as THREE from 'three';
import type {FilmWorld} from '../film/types';
import {segment, smooth, smoother} from '../film/easing';
import {addStudioLights, createParticleField, disposeTree, glowMaterial, INK, makeLabel, obsidianMaterial} from '../three/materials';
import {DEMO} from '../content/demo';

const setOpacity = (sprite: THREE.Sprite, value: number) => {
  (sprite.material as THREE.SpriteMaterial).opacity = value;
};

function makeShell(color = '#efbd68') {
  const group = new THREE.Group();
  const material = new THREE.MeshPhysicalMaterial({
    color: '#17232b', emissive: color, emissiveIntensity: 0.1,
    metalness: 0.15, roughness: 0.12, transmission: 0.72,
    transparent: true, opacity: 0.28, thickness: 0.7,
    clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(4.5, 5.1, 1.65), material);
  group.add(box);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(box.geometry),
    new THREE.LineBasicMaterial({color, transparent: true, opacity: 0.72}),
  );
  group.add(edges);
  for (const x of [-2.12, 2.12]) {
    for (const y of [-2.38, 2.38]) {
      const rivet = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMaterial(color, 0.9));
      rivet.position.set(x, y, 0.87);
      group.add(rivet);
    }
  }
  return {group, material, edgeMaterial: edges.material};
}

function makeLayer(name: string, index: number) {
  const group = new THREE.Group();
  const colors = ['#efbd68', '#6edfd8', '#a8cfff', '#e6a876'];
  const plateMaterial = new THREE.MeshPhysicalMaterial({
    color: '#13202a', emissive: colors[index], emissiveIntensity: 0.2,
    metalness: 0.55, roughness: 0.24, transparent: true, opacity: 0.82,
    clearcoat: 0.8,
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.64, 1.05), plateMaterial);
  group.add(plate);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(3.82, 0.045, 1.12), glowMaterial(colors[index], 0.72));
  rail.position.y = 0.31;
  group.add(rail);
  const label = makeLabel(name, '#f3e5c7', 37, 768);
  label.scale.set(3.55, 0.74, 1);
  label.position.set(0, 0, 0.58);
  group.add(label);
  for (let i = 0; i < 5; i++) {
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.03), glowMaterial(colors[index], 0.5));
    bit.position.set(-1.35 + i * 0.34, -0.2, 0.55);
    group.add(bit);
  }
  return {group, plateMaterial};
}

export function createMemoryWorld(): FilmWorld {
  const scene = new THREE.Scene();
  scene.background = INK.clone();
  scene.fog = new THREE.FogExp2('#05070c', 0.024);
  const camera = new THREE.PerspectiveCamera(39, 16 / 9, 0.1, 140);
  addStudioLights(scene, 1.2);
  const coreLight = new THREE.PointLight('#efbd68', 28, 24, 2);
  coreLight.position.set(0, 4, 4);
  scene.add(coreLight);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(12, 12.8, 0.35, 80), obsidianMaterial());
  floor.position.y = -0.25;
  scene.add(floor);
  const floorRing = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.025, 5, 128), glowMaterial('#d5a553', 0.28));
  floorRing.rotation.x = Math.PI / 2;
  floorRing.position.y = -0.05;
  scene.add(floorRing);

  const core = new THREE.Group();
  core.position.y = 2.8;
  const shell = makeShell();
  core.add(shell.group);
  const layers = DEMO.projectLayers.map((name, index) => {
    const layer = makeLayer(name, index);
    layer.group.position.y = -1.55 + index * 1.03;
    core.add(layer.group);
    return layer;
  });
  scene.add(core);
  const title = makeLabel('.DDPROJ', '#ffe2a3', 72);
  title.position.set(0, 6.45, 0);
  title.scale.set(5.3, 1.1, 1);
  scene.add(title);
  const caption = makeLabel('PORTABLE PROJECT CORE', '#b8a57e', 32);
  caption.position.set(0, 5.75, 0);
  caption.scale.set(4.6, 0.95, 1);
  scene.add(caption);

  const checksum = new THREE.Group();
  checksum.position.y = 2.8;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.035, 6, 128), glowMaterial('#efbd68', 0.45));
  checksum.add(ring);
  const tickMaterial = new THREE.MeshStandardMaterial({color: '#5d482b', emissive: '#efbd68', emissiveIntensity: 0.4, metalness: 0.7, roughness: 0.28});
  for (let i = 0; i < 48; i++) {
    const angle = i / 48 * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(i % 4 === 0 ? 0.09 : 0.045, 0.28, 0.08), tickMaterial);
    tick.position.set(Math.cos(angle) * 3.45, Math.sin(angle) * 3.45, 0);
    tick.rotation.z = angle - Math.PI / 2;
    checksum.add(tick);
  }
  scene.add(checksum);
  const sha = makeLabel('SHA-256  /  VERIFIED', '#f3cc82', 39);
  sha.position.set(0, -0.05, 1.1);
  sha.scale.set(4.8, 1, 1);
  scene.add(sha);

  const backup = makeShell('#88cfe2');
  backup.group.scale.setScalar(0.5);
  backup.group.position.set(-5.4, 1.55, -1.3);
  scene.add(backup.group);
  const bak = makeLabel('.BAK  /  RECOVERY COPY', '#a7dcec', 34);
  bak.position.set(-5.4, 3.55, -1.3);
  bak.scale.set(4.1, 0.85, 1);
  scene.add(bak);

  const incoming = makeShell('#f7d58e');
  incoming.group.position.set(5.6, 2.8, 0);
  incoming.group.scale.setScalar(0.82);
  scene.add(incoming.group);
  const tmp = makeLabel('VERIFIED  /  READY', '#f7d58e', 32);
  tmp.position.set(0, 3.25, 0);
  tmp.scale.set(3.7, 0.77, 1);
  incoming.group.add(tmp);
  const swapCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(5.6, 2.8, 0), new THREE.Vector3(3.8, 6.5, 0),
    new THREE.Vector3(1.5, 5.7, 0), new THREE.Vector3(0, 2.8, 0),
  );
  const swapMaterial = glowMaterial('#efbd68', 0);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(swapCurve, 64, 0.025, 6, false), swapMaterial));
  const atomic = makeLabel('ATOMIC REPLACE', '#f5cf88', 38);
  atomic.position.set(2.8, 7, 0);
  atomic.scale.set(4.2, 0.88, 1);
  scene.add(atomic);

  const scanner = new THREE.Group();
  const scanBar = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.055, 2.1), glowMaterial('#6ff5e8', 0.9));
  scanner.add(scanBar);
  const scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2), glowMaterial('#6ff5e8', 0.1));
  scanPlane.rotation.x = -Math.PI / 2;
  scanner.add(scanPlane);
  scanner.position.y = 0.3;
  scene.add(scanner);
  const recovery = makeLabel('RECOVERY SCAN', '#78eee4', 39);
  recovery.position.set(-3.9, 6.1, 0);
  recovery.scale.set(4.2, 0.88, 1);
  scene.add(recovery);
  const particles = createParticleField(520, 26, 208, '#e6c783');
  particles.position.y = 4;
  scene.add(particles);

  return {
    scene,
    camera,
    update(context) {
      const t = context.localTime;
      const assemble = smoother(segment(t, 0.15, 1.55));
      layers.forEach((layer, i) => {
        const spread = 1 - assemble;
        layer.group.position.y = -1.55 + i * 1.03 + (i - 1.5) * spread * 0.72;
        layer.group.position.z = spread * (i % 2 ? -1.1 : 1.1);
        layer.group.rotation.x = spread * (i % 2 ? -0.35 : 0.35);
        layer.plateMaterial.emissiveIntensity = 0.16 + smooth(segment(t, 0.45 + i * 0.2, 1.3 + i * 0.2)) * 0.42;
      });
      core.rotation.y = Math.sin(t * 0.32) * 0.1;
      core.position.y = 2.8 + Math.sin(t * 0.9) * 0.06;
      const verify = smoother(segment(t, 1.3, 3.25));
      checksum.rotation.z = t * 0.12 + (1 - verify) * -1.4;
      checksum.scale.setScalar(0.82 + verify * 0.18);
      tickMaterial.emissiveIntensity = 0.25 + verify * 1.25 + Math.pow(Math.max(0, Math.sin(t * 4)), 10) * 0.6;
      setOpacity(sha, 0.25 + verify * 0.75);

      const swap = smoother(segment(t, 3.35, 5.35));
      const swapping = t >= 3.2 && t <= 5.75;
      incoming.group.visible = swapping;
      incoming.group.position.copy(swapCurve.getPointAt(swap));
      incoming.group.scale.setScalar(0.82 + swap * 0.18);
      incoming.group.rotation.y = (1 - swap) * -0.65;
      incoming.material.opacity = 0.28 * (1 - smooth(segment(swap, 0.82, 1)));
      incoming.edgeMaterial.opacity = 0.72 * (1 - smooth(segment(swap, 0.82, 1)));
      swapMaterial.opacity = swapping ? Math.sin(swap * Math.PI) * 0.55 : 0;
      setOpacity(atomic, swapping ? Math.sin(segment(t, 3.2, 5.75) * Math.PI) : 0);
      shell.material.emissiveIntensity = 0.1 + smooth(segment(t, 4.95, 5.4)) * 0.32;

      const restore = segment(t, 5.85, 7.85);
      const restoring = t >= 5.85 && t <= 7.85;
      scanner.visible = restoring;
      scanner.position.y = 0.3 + smoother(restore) * 5.25;
      scanner.rotation.y = core.rotation.y;
      setOpacity(recovery, restoring ? Math.sin(restore * Math.PI) : 0);
      backup.material.emissiveIntensity = 0.1 + (restoring ? Math.sin(restore * Math.PI) * 0.85 : 0);
      backup.edgeMaterial.opacity = 0.45 + (restoring ? Math.sin(restore * Math.PI) * 0.5 : 0);
      backup.group.position.y = 1.55 + Math.sin(t * 0.8) * 0.08;
      coreLight.intensity = 24 + verify * 12 + (restoring ? 12 : 0);
      coreLight.color.set(restoring ? '#72e8df' : '#efbd68');
      floorRing.rotation.z = t * 0.035;
      particles.rotation.y = t * 0.014;
      (particles.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      const move = smoother(segment(t, 0, 8));
      camera.position.set(7.8 - move * 3.4 + Math.sin(t * 0.25) * 0.35, 6.7 - move * 0.8, 17.5 - move * 2.2);
      camera.lookAt(0, 2.7, 0);
      camera.aspect = context.width / context.height;
      camera.updateProjectionMatrix();
    },
    dispose() { disposeTree(scene); },
  };
}
