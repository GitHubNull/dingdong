import * as THREE from 'three';
import type {FilmWorld} from '../film/types';
import {segment, smooth, smoother} from '../film/easing';
import {addStudioLights, createParticleField, disposeTree, glowMaterial, INK, makeLabel, obsidianMaterial} from '../three/materials';
import {DEMO} from '../content/demo';

interface Gate {
  group: THREE.Group;
  trim: THREE.MeshStandardMaterial;
  veil: THREE.MeshBasicMaterial;
  send: THREE.Sprite;
  path: THREE.MeshBasicMaterial;
  returning?: THREE.MeshBasicMaterial;
  outbound: THREE.CubicBezierCurve3;
  inbound?: THREE.CubicBezierCurve3;
  packet: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
}

const opacity = (sprite: THREE.Sprite, value: number) => {
  (sprite.material as THREE.SpriteMaterial).opacity = value;
};

function makeCurve(end: THREE.Vector3, reverse = false) {
  const origin = new THREE.Vector3(0, 1.65, 1.1);
  const a = origin.clone().lerp(end, 0.3);
  const b = origin.clone().lerp(end, 0.72);
  a.y = 3.1;
  b.y = 3.7;
  a.z += reverse ? -1.1 : 0.8;
  b.x += reverse ? 0.8 : -0.4;
  return reverse
    ? new THREE.CubicBezierCurve3(end, b, a, origin)
    : new THREE.CubicBezierCurve3(origin, a, b, end);
}

function makePath(curve: THREE.CubicBezierCurve3, color: string) {
  const material = glowMaterial(color, 0.04);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.025, 6, false), material);
  return {mesh, material};
}

function makeGate(tool: string, index: number): Gate {
  const group = new THREE.Group();
  const color = index === 2 ? '#68e6dd' : '#efbd68';
  const trim = obsidianMaterial(color);
  trim.color.set('#211b16');
  trim.emissiveIntensity = 0.18;
  const dark = obsidianMaterial('#100c08');
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.25, 1.05), dark);
  base.position.y = 0.12;
  group.add(base);
  for (const x of [-1.05, 1.05]) {
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 2.2, 8), trim);
    column.position.set(x, 1.28, 0);
    group.add(column);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.18, 8), trim);
    foot.position.set(x, 0.3, 0);
    group.add(foot);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.105, 8, 48, Math.PI), trim);
  arch.position.y = 2.35;
  group.add(arch);
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), trim);
  crown.position.y = 3.53;
  group.add(crown);
  const veil = glowMaterial(color, 0.025);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 2.45), veil);
  door.position.set(0, 1.52, -0.05);
  group.add(door);
  const name = makeLabel(`${String(index + 1).padStart(2, '0')}  ${tool}`, '#f7ddb0', 46, 640);
  name.position.y = 4.05;
  name.scale.set(4.25, 1.06, 1);
  group.add(name);
  const send = makeLabel('SEND TO  →', color, 42, 512);
  send.position.set(0, 3.3, 0.15);
  send.scale.set(3.1, 0.97, 1);
  opacity(send, 0);
  group.add(send);
  const angle = THREE.MathUtils.lerp(-2.62, -0.52, index / 6);
  group.position.set(Math.cos(angle) * 10.2, 0, Math.sin(angle) * 10.2);
  group.lookAt(0, 1.5, 3.5);
  const end = group.position.clone().add(new THREE.Vector3(0, 1.65, 0));
  const outbound = makeCurve(end);
  const route = makePath(outbound, color);
  const packet = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), glowMaterial(color));
  packet.visible = false;
  const gate: Gate = {group, trim, veil, send, path: route.material, outbound, packet};
  group.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.5), glowMaterial(color, 0.16)));
  if (index === 2) {
    const inbound = makeCurve(end, true);
    const back = makePath(inbound, '#71f5e7');
    gate.inbound = inbound;
    gate.returning = back.material;
    group.userData.returnMesh = back.mesh;
  }
  group.userData.routeMesh = route.mesh;
  return gate;
}

export function createWorkbenchWorld(): FilmWorld {
  const scene = new THREE.Scene();
  scene.background = INK.clone();
  scene.fog = new THREE.FogExp2('#05070c', 0.022);
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 160);
  addStudioLights(scene, 1.15);
  const heartLight = new THREE.PointLight('#f5bd63', 20, 24, 2);
  heartLight.position.set(0, 3, 2);
  scene.add(heartLight);

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(15, 15.8, 0.35, 96), obsidianMaterial());
  floor.position.y = -0.3;
  scene.add(floor);
  const rings = new THREE.Group();
  for (const radius of [3.1, 6.6, 11.8]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 4, 128), glowMaterial('#c69a51', 0.18));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.09;
    rings.add(ring);
  }
  scene.add(rings);

  const heart = new THREE.Group();
  heart.position.z = 1.1;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.25, 0.65, 12), obsidianMaterial());
  pedestal.position.y = 0.25;
  heart.add(pedestal);
  const coreMaterial = new THREE.MeshPhysicalMaterial({
    color: '#17130e', emissive: '#d89432', emissiveIntensity: 0.55,
    metalness: 0.72, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.12,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), coreMaterial);
  core.position.y = 1.65;
  heart.add(core);
  const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.32, 1), glowMaterial('#f2c56f', 0.2));
  cage.material.wireframe = true;
  cage.position.y = 1.65;
  heart.add(cage);
  const id = makeLabel(DEMO.requestId, '#ffe4aa', 68);
  id.position.set(0, 1.72, 1.25);
  id.scale.set(4.3, 0.9, 1);
  heart.add(id);
  const request = makeLabel(`${DEMO.method}  ${DEMO.path}`, '#d8c7a5', 38);
  request.position.set(0, 0.88, 1.1);
  request.scale.set(5.4, 1.12, 1);
  heart.add(request);
  const host = makeLabel(DEMO.host, '#79dcd7', 32);
  host.position.set(0, 0.35, 1.05);
  host.scale.set(4.3, 0.9, 1);
  heart.add(host);
  scene.add(heart);

  const gates = DEMO.tools.map((tool, index) => makeGate(tool, index));
  gates.forEach(gate => {
    scene.add(gate.group, gate.group.userData.routeMesh as THREE.Mesh, gate.packet);
    if (gate.group.userData.returnMesh) scene.add(gate.group.userData.returnMesh as THREE.Mesh);
  });
  const mockLoop = makeLabel('REQUEST  →  MOCK  →  RESPONSE', '#78f5e9', 34);
  mockLoop.position.set(0, 4.65, -5.6);
  mockLoop.scale.set(6.5, 1.35, 1);
  opacity(mockLoop, 0);
  scene.add(mockLoop);
  const particles = createParticleField(620, 32, 84, '#d9b76e');
  particles.position.y = 5;
  scene.add(particles);

  return {
    scene,
    camera,
    update(context) {
      const t = context.localTime;
      const intro = smoother(segment(t, 0, 1.2));
      heart.scale.setScalar(0.72 + intro * 0.28);
      heart.position.y = Math.sin(t * 1.25) * 0.07;
      core.rotation.set(t * 0.16, t * 0.31, t * 0.08);
      cage.rotation.set(-t * 0.11, -t * 0.22, 0);
      coreMaterial.emissiveIntensity = 0.5 + Math.pow(Math.max(0, Math.sin(t * 3.2)), 8) * 0.8;
      rings.rotation.y = t * 0.025;
      let activeLight = 0;
      gates.forEach((gate, index) => {
        const start = 1.05 + index * 1.67;
        const p = segment(t, start, start + 1.35);
        const active = t >= start && t < start + 1.35;
        const done = t >= start + 1.35;
        const energy = active ? Math.sin(p * Math.PI) : done ? 0.12 : 0;
        activeLight = Math.max(activeLight, energy);
        gate.trim.emissiveIntensity = 0.18 + energy * 2.8;
        gate.veil.opacity = 0.025 + energy * 0.24;
        gate.path.opacity = 0.035 + energy * 0.72 + (done ? 0.035 : 0);
        if (gate.returning) gate.returning.opacity = 0.025 + (active && p > 0.52 ? energy * 0.85 : 0);
        gate.group.position.y = energy * 0.13;
        opacity(gate.send, active ? smooth(segment(p, 0, 0.18)) * (1 - smooth(segment(p, 0.82, 1))) : 0);
        gate.packet.visible = active;
        if (active) {
          const returning = index === 2 && p >= 0.52;
          const local = index === 2 ? (returning ? (p - 0.52) / 0.48 : p / 0.52) : p;
          const curve = returning ? gate.inbound! : gate.outbound;
          gate.packet.position.copy(curve.getPointAt(smoother(local)));
          gate.packet.scale.setScalar(0.85 + Math.sin(local * Math.PI) * 0.65);
          gate.packet.material.color.set(returning ? '#71f5e7' : index === 2 ? '#efbd68' : '#ffd586');
        }
      });
      const mockP = segment(t, 1.05 + 2 * 1.67, 1.05 + 2 * 1.67 + 1.35);
      opacity(mockLoop, t > 4.39 && t < 5.74 && mockP > 0.48 ? Math.sin((mockP - 0.48) / 0.52 * Math.PI) : 0);
      heartLight.intensity = 18 + activeLight * 35;
      particles.rotation.y = t * 0.018;
      (particles.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      const settle = smoother(segment(t, 11.7, 14));
      camera.position.set(Math.sin(t * 0.18) * 1.3, 10.8 - intro * 1.3 + Math.sin(t * 0.3) * 0.22, 25 - intro * 2.8 - settle * 1.8);
      camera.lookAt(0, 1.55, -2.4);
      camera.aspect = context.width / context.height;
      camera.updateProjectionMatrix();
    },
    dispose() { disposeTree(scene); },
  };
}
