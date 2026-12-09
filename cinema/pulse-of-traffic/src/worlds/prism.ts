import * as THREE from 'three';
import type {FilmWorld} from '../film/types';
import {clamp, mix, pulse, segment, smooth, smoother} from '../film/easing';
import {FPS} from '../film/timeline';
import {
  addStudioLights, createParticleField, disposeTree, glowMaterial,
  lineMaterial, makeLabel, obsidianMaterial,
} from '../three/materials';
import {DEMO} from '../content/demo';
import {COPY_ZH} from '../content/copy.zh-CN';

const ROLE_COLORS = ['#70e5df', '#d7b5ff', '#efbd68', '#a5adbd'];
const VERDICTS = [
  {label: '安全', color: '#59e39b'},
  {label: COPY_ZH.review, color: '#ff5964'},
  {label: '待确认', color: '#f2c75c'},
  {label: '错误', color: '#9299a8'},
];
const LAYER_Z = [1, -5, -11];
const ROLE_X = [-6, -2, 2, 6];

function label(text: string, position: THREE.Vector3, color = '#f5deb1', size = 54, width = 900) {
  const sprite = makeLabel(text, color, size, width);
  sprite.scale.multiplyScalar(.76);
  sprite.position.copy(position);
  sprite.material.depthTest = false;
  sprite.renderOrder = 20;
  return sprite;
}

function beam(from: THREE.Vector3, to: THREE.Vector3, color: string, radius = 0.045) {
  const delta = to.clone().sub(from);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, delta.length(), 8),
    glowMaterial(color, 0.72),
  );
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  return mesh;
}

function frame(width: number, height: number, color: string) {
  const points = [
    new THREE.Vector3(-width / 2, -height / 2, 0), new THREE.Vector3(width / 2, -height / 2, 0),
    new THREE.Vector3(width / 2, height / 2, 0), new THREE.Vector3(-width / 2, height / 2, 0),
    new THREE.Vector3(-width / 2, -height / 2, 0),
  ];
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial(color, 0.5));
}

export function createPrismWorld(): FilmWorld {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#03050b');
  scene.fog = new THREE.FogExp2('#050711', 0.018);
  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 140);
  addStudioLights(scene, .55);
  const particles = createParticleField(620, 46, 42, '#cbb5ff');
  particles.position.z = -8;
  scene.add(particles);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 90), obsidianMaterial('#120b20'));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -5.6, -8);
  scene.add(floor);
  const grid = new THREE.GridHelper(70, 35, '#34244d', '#111321');
  grid.position.set(0, -5.55, -8);
  scene.add(grid);

  const source = new THREE.Group();
  const sourceCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 1), obsidianMaterial('#4d3264'));
  const sourceHalo = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), glowMaterial('#d7b5ff', 0.12));
  source.add(sourceCore, sourceHalo, label(`${DEMO.requestId}  ·  ${DEMO.method} ${DEMO.path}`, new THREE.Vector3(0, 1.65, 0), '#f3e6ff', 48));
  source.position.set(0, 0, 11);
  scene.add(source);
  const incoming = beam(new THREE.Vector3(0, 0, 18), new THREE.Vector3(0, 0, 11), '#d7b5ff', 0.09);
  scene.add(incoming);

  const split = new THREE.Group();
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.8, 0),
    new THREE.MeshPhysicalMaterial({color: '#b999e8', metalness: 0.08, roughness: 0.08, transmission: 0.72, thickness: 1.8, transparent: true, opacity: 0.65, emissive: '#5c327d', emissiveIntensity: 0.35}),
  );
  crystal.scale.set(1.5, 2.2, 1.1);
  split.add(crystal, new THREE.Mesh(new THREE.OctahedronGeometry(2.25, 0), glowMaterial('#caa7ff', 0.08)));
  split.position.set(0, 0, 7);
  scene.add(split);
  scene.add(beam(new THREE.Vector3(0, 0, 11), new THREE.Vector3(0, 0, 7), '#d7b5ff', 0.08));

  const roleLabels: THREE.Sprite[] = [];
  const roleBeams: THREE.Mesh[] = [];
  const travelers: THREE.Mesh[] = [];
  DEMO.roles.forEach((role, i) => {
    const roleLabel = label(role, new THREE.Vector3(ROLE_X[i], 4.65, 5.6), ROLE_COLORS[i], 54, 600);
    roleLabels.push(roleLabel);
    scene.add(roleLabel);
    scene.add(beam(new THREE.Vector3(0, 0, 7), new THREE.Vector3(ROLE_X[i], (i - 1.5) * 0.35, 4), ROLE_COLORS[i], 0.055));
    for (let section = 0; section < 4; section++) {
      const z0 = section === 0 ? 4 : LAYER_Z[section - 1];
      const z1 = section < 3 ? LAYER_Z[section] : -17;
      const roleBeam = beam(
        new THREE.Vector3(ROLE_X[i], (i - 1.5) * 0.35, z0),
        new THREE.Vector3(ROLE_X[i], (i - 1.5) * 0.35, z1), ROLE_COLORS[i], 0.04,
      );
      roleBeams.push(roleBeam);
      scene.add(roleBeam);
    }
    const traveler = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), glowMaterial(ROLE_COLORS[i]));
    travelers.push(traveler);
    scene.add(traveler);
  });

  const glassLayers: THREE.Mesh<THREE.BoxGeometry, THREE.MeshPhysicalMaterial>[] = [];
  const layerFrames: THREE.Line[] = [];
  const layerLabels: THREE.Sprite[] = [];
  DEMO.authzLayers.forEach((name, i) => {
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(17, 9.2, 0.18),
      new THREE.MeshPhysicalMaterial({color: '#7e68a8', metalness: 0.1, roughness: 0.12, transmission: 0.82, thickness: 0.5, transparent: true, opacity: 0.16, emissive: '#6b3b92', emissiveIntensity: 0.05, side: THREE.DoubleSide}),
    );
    glass.position.set(0, 0, LAYER_Z[i]);
    glassLayers.push(glass);
    scene.add(glass);
    const edge = frame(17, 9.2, '#caa7ff');
    edge.position.set(0, 0, LAYER_Z[i] + 0.13);
    layerFrames.push(edge);
    scene.add(edge);
    const layerLabel = label(`0${i + 1}  ${name}`, new THREE.Vector3(0, -5.05, LAYER_Z[i]), '#e4d4ff', 52);
    layerLabels.push(layerLabel);
    scene.add(layerLabel);
  });

  const verdicts: THREE.Group[] = [];
  VERDICTS.forEach((verdict, i) => {
    const group = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), new THREE.MeshStandardMaterial({color: verdict.color, emissive: verdict.color, emissiveIntensity: 0.6, metalness: 0.45, roughness: 0.22}));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 12), glowMaterial(verdict.color, 0.18));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.025, 6, 64), glowMaterial(verdict.color, 0.7));
    group.add(gem, halo, ring, label(verdict.label, new THREE.Vector3(0, -1.55, 0), verdict.color, i === 1 ? 45 : 56, 1000));
    group.position.set(ROLE_X[i], (i - 1.5) * 0.35, -18);
    verdicts.push(group);
    scene.add(group);
  });

  const modeLabels = ['多角色横向', '垂直越权', 'ID 批量替换'].map((text, i) => {
    const sprite = label(text, new THREE.Vector3((i - 1) * 6.3, 6.3, -7), '#cdb9eb', 48, 650);
    scene.add(sprite);
    return sprite;
  });
  const resultTitle = label('同一请求 · 四种身份 · 四态判决', new THREE.Vector3(0, 5.2, -18), '#f5deb1', 58, 1200);
  scene.add(resultTitle);

  const target = new THREE.Vector3();
  return {
    scene,
    camera,
    update(context) {
      const t = Math.max(0, context.frame - context.shot.start) / FPS;
      const reveal = smooth(segment(t, 0, 1.4));
      const result = smoother(segment(t, 13.7, 14.6));
      particles.material.uniforms.uTime.value = t;
      particles.rotation.y = t * 0.012;
      source.rotation.y = t * 0.35;
      sourceCore.rotation.x = t * 0.18;
      sourceHalo.scale.setScalar(1 + 0.12 * Math.sin(t * 2.4));
      crystal.rotation.set(t * 0.12, t * 0.32, Math.sin(t * 0.4) * 0.08);
      split.scale.setScalar(0.72 + reveal * 0.28 + pulse(t, 3.5, 0.35) * 0.12);
      roleLabels.forEach((sprite, i) => { sprite.material.opacity = smooth(segment(t, 0.6 + i * 0.12, 1.6 + i * 0.12)); });
      roleBeams.forEach((mesh, i) => { (mesh.material as THREE.MeshBasicMaterial).opacity = 0.22 + reveal * 0.48 + 0.12 * Math.sin(t * 3 - i * 0.3); });
      travelers.forEach((mesh, i) => {
        const travel = (t * 0.115 + i * 0.055) % 1;
        mesh.position.set(ROLE_X[i], (i - 1.5) * 0.35, mix(5.5, -17, travel));
        mesh.scale.setScalar(0.7 + pulse(travel, 0.5, 0.12) * 0.8);
      });
      [2, 6, 10].forEach((at, i) => {
        const on = smoother(segment(t, at, at + 0.8));
        const flash = pulse(t, at + 0.3, 0.22);
        glassLayers[i].material.opacity = 0.09 + on * 0.2 + flash * 0.2;
        glassLayers[i].material.emissiveIntensity = 0.04 + on * 0.34 + flash * 0.8;
        (layerFrames[i].material as THREE.LineBasicMaterial).opacity = 0.15 + on * 0.65 + flash * 0.2;
        layerLabels[i].material.opacity = 0.25 + on * 0.75;
        glassLayers[i].scale.x = 0.94 + on * 0.06;
      });
      verdicts.forEach((group, i) => {
        group.scale.setScalar(Math.max(0.001, result * 1.55 * (1 + pulse(t, 14.3 + i * 0.08, 0.2) * 0.18)));
        group.rotation.y = t * 0.3 + i;
        group.children[2].rotation.z = t * (i % 2 ? -0.45 : 0.45);
      });
      modeLabels.forEach((sprite, i) => { sprite.material.opacity = smooth(segment(t, 10.8 + i * 0.25, 11.8 + i * 0.25)) * (1 - result * 0.25); });
      resultTitle.material.opacity = result;

      const fly = smoother(segment(t, 0, 14));
      const orbit = segment(t, 10, 16);
      camera.position.set(
        mix(0, 1.5, fly) + Math.sin(t * 0.35) * 1.1,
        mix(5.8, 2.8, fly) + Math.sin(t * 0.42) * 0.45,
        mix(29, -4.5, fly) - smooth(orbit) * 9 + smooth(segment(t, 12.5, 15)) * 14,
      );
      target.set(0, mix(0, -0.2, fly), mix(2, -18, smooth(segment(t, 7, 15))));
      camera.lookAt(target);
      camera.fov = 50 + pulse(t, 14, 0.65) * 5;
      camera.updateProjectionMatrix();
      camera.rotateZ(Math.sin(clamp(t / 16) * Math.PI) * 0.012);
    },
    dispose() { disposeTree(scene); },
  };
}
