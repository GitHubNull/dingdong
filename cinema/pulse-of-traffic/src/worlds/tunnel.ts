import * as THREE from 'three';
import type {FilmWorld, FrameContext} from '../film/types';
import {clamp, inOutCubic, outCubic, seeded, segment, smooth} from '../film/easing';
import {DEMO} from '../content/demo';
import {addStudioLights, createParticleField, disposeTree, glowMaterial, makeLabel} from '../three/materials';

function makePanel(kicker: string, lines: string[], accent = '#efbd68') {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 400;
  const c = canvas.getContext('2d')!;
  c.fillStyle = 'rgba(4,9,17,.94)'; c.fillRect(0, 0, 1024, 400);
  const gradient = c.createLinearGradient(0, 0, 1024, 0); gradient.addColorStop(0, accent); gradient.addColorStop(1, 'rgba(20,50,60,.15)');
  c.fillStyle = gradient; c.fillRect(0, 0, 1024, 5); c.fillRect(0, 0, 5, 400);
  c.strokeStyle = 'rgba(130,185,195,.24)'; c.lineWidth = 2; c.strokeRect(12, 12, 1000, 376);
  c.font = '500 27px "Noto Sans CJK SC", sans-serif'; c.fillStyle = accent; c.fillText(kicker, 46, 60);
  c.font = '34px "Noto Sans Mono CJK SC", monospace'; c.fillStyle = '#e5edf0';
  lines.forEach((line, i) => c.fillText(line, 46, 137 + i * 67));
  c.fillStyle = accent; c.fillRect(940, 39, 30, 3); c.fillRect(965, 23, 3, 30);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false});
  return new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.8125), material);
}

export function createTunnelWorld(): FilmWorld {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#02050b');
  scene.fog = new THREE.FogExp2('#040a13', .025);
  const camera = new THREE.PerspectiveCamera(46, 2560 / 1080, .08, 180);
  addStudioLights(scene, 1.1);
  const tunnel = new THREE.Group(); scene.add(tunnel);
  const ringMaterial = new THREE.MeshStandardMaterial({color: '#132832', metalness: .88, roughness: .24, emissive: '#176c70', emissiveIntensity: .75});
  const goldRingMaterial = new THREE.MeshStandardMaterial({color: '#4a3517', metalness: .9, roughness: .2, emissive: '#b87924', emissiveIntensity: .8});
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < 30; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.65, i % 5 === 0 ? .105 : .045, 6, 72), i % 5 === 0 ? goldRingMaterial : ringMaterial);
    ring.position.z = 18 - i * 2.25; ring.rotation.z = i * .21; tunnel.add(ring); rings.push(ring);
    if (i % 3 === 0) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(4.42, .024, 4, 48, Math.PI * 1.35), glowMaterial(i % 2 ? '#efbd68' : '#62e6df', .72));
      arc.position.z = ring.position.z + .08; arc.rotation.z = -i * .41; tunnel.add(arc); rings.push(arc);
    }
  }
  for (let i = 0; i < 8; i++) {
    const angle = i / 8 * Math.PI * 2;
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 68, 5), glowMaterial(i % 2 ? '#3b8e91' : '#8d642b', .5));
    rail.rotation.x = Math.PI / 2; rail.position.set(Math.cos(angle) * 4.65, Math.sin(angle) * 4.65, -15); tunnel.add(rail);
  }
  const skin = new THREE.Mesh(new THREE.CylinderGeometry(4.7, 4.7, 68, 48, 1, true), new THREE.MeshBasicMaterial({color: '#15333e', transparent: true, opacity: .055, side: THREE.BackSide, depthWrite: false}));
  skin.rotation.x = Math.PI / 2; skin.position.z = -15; tunnel.add(skin);

  const core = new THREE.Group(); scene.add(core);
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 2), new THREE.MeshPhysicalMaterial({color: '#153d45', metalness: .25, roughness: .12, transmission: .45, transparent: true, opacity: .72, emissive: '#0b6b6b', emissiveIntensity: .65, wireframe: true}));
  core.add(shell);
  const heart = new THREE.Mesh(new THREE.DodecahedronGeometry(.7, 1), new THREE.MeshStandardMaterial({color: '#e5ad54', metalness: .65, roughness: .18, emissive: '#ff9d2e', emissiveIntensity: 1.8})); core.add(heart);
  const coreRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.75 + i * .22, .025, 5, 80), glowMaterial(i === 1 ? '#62e6df' : '#efbd68', .9));
    orbit.rotation.set(i * .8, i * .65, i * .4); core.add(orbit); coreRings.push(orbit);
  }
  const shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.07, 0), glowMaterial('#f5cf83', .8), 48); core.add(shards);
  const dummy = new THREE.Object3D();
  const requestId = makeLabel(`${DEMO.requestId}  /  FROZEN REQUEST`, '#ffe0a0', 45, 1000); requestId.position.y = 2.15; core.add(requestId);

  const requestPanel = makePanel('01  REQUEST LINE', [`${DEMO.method} ${DEMO.path} HTTP/1.1`]);
  const oldHeader = makePanel('02  HEADERS  /  ORIGINAL', [`Host: ${DEMO.host}`, DEMO.authorization, 'Cookie: sid=guest-042'], '#62e6df');
  const newHeader = makePanel('02  HEADERS  /  REWRITTEN', [`Host: ${DEMO.host}`, DEMO.authorization, 'Cookie: sid=operator-042'], '#f2bd62');
  const bodyPanel = makePanel('03  BODY  /  JSON', ['{ "orderId": 42,', '  "include": ["items", "payment"] }'], '#a9cbd1');
  const panels = [requestPanel, oldHeader, newHeader, bodyPanel]; panels.forEach(panel => scene.add(panel));
  newHeader.position.z = .015;
  const destinations = [new THREE.Vector3(-3.25, 3.05, 0), new THREE.Vector3(3.25, 0, 0), new THREE.Vector3(3.25, 0, 0), new THREE.Vector3(-3.25, -3.05, 0)];

  const wsCount = 120;
  const wsFrames = new THREE.InstancedMesh(new THREE.BoxGeometry(.18, .065, .65), glowMaterial('#62e6df', .58), wsCount);
  for (let i = 0; i < wsCount; i++) wsFrames.setColorAt(i, new THREE.Color(i % 5 === 0 ? '#efbd68' : '#55c9ca'));
  wsFrames.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(wsFrames);
  const wsLabel = makeLabel('WS  /  BACKGROUND FRAME STREAM', '#77bfc4', 34, 1000); wsLabel.position.set(8, 4.5, -9); scene.add(wsLabel);
  const tlsLabel = makeLabel('TLS 1.3  ·  ENCRYPTED CHANNEL', '#d8bd83', 36, 1000); tlsLabel.position.set(-6, -4.1, 5); scene.add(tlsLabel);
  const forwardLabel = makeLabel('FORWARD  →  放行', '#ffe0a0', 62, 850); forwardLabel.position.set(0, 0, 1); scene.add(forwardLabel);
  const forwardParticles = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.095, 0), glowMaterial('#ffd17c', .95), 72);
  forwardParticles.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(forwardParticles);
  const stars = createParticleField(650, 60, 142, '#62e6df'); scene.add(stars);
  const coreLight = new THREE.PointLight('#ffc66d', 55, 22, 1.6); scene.add(coreLight);
  const tlsLight = new THREE.PointLight('#4ce5df', 38, 24, 1.7); scene.add(tlsLight);
  const look = new THREE.Vector3();

  function update(ctx: FrameContext) {
    const t = ctx.localTime;
    const frozen = Math.min(t, 2); const unfold = smooth(segment(t, 2.4, 5));
    const rewrite = smooth(segment(t, 6.2, 7.5)); const forward = outCubic(segment(t, 9.5, 11.3));
    camera.aspect = ctx.width / ctx.height; camera.updateProjectionMatrix();
    if (t <= 2) {
      const approach = inOutCubic(t / 2);
      camera.position.set(Math.sin(t * .25) * .5 * (1 - approach), -1 + approach, 22 - approach * 10);
      look.set(0, 0, 0);
    } else {
      const orbit = smooth(segment(t, 2, 9.5)); const angle = orbit * Math.PI + forward * .2;
      const radius = 12 + forward * 5;
      camera.position.set(Math.sin(angle) * radius, Math.sin(orbit * Math.PI) * 2, Math.cos(angle) * radius);
      look.set(0, 0, -forward * 5);
    }
    camera.lookAt(look);
    tunnel.rotation.z = Math.sin(frozen * .18) * .07;
    rings.forEach((ring, i) => {
      ring.rotation.z = i * .21 + frozen * (i % 2 ? .09 : -.055);
      const wave = Math.max(0, 1 - Math.abs(((i * 1.7 - forward * 34 + 70) % 35) - 17.5) / 4);
      ring.scale.setScalar(1 + wave * forward * .09);
    });
    ringMaterial.emissiveIntensity = .5 + Math.sin(frozen * 1.4) * .15 + forward * 1.2;
    goldRingMaterial.emissiveIntensity = .65 + forward * 2.4;
    core.position.z = -forward * 16; core.scale.setScalar(1 - forward * .32);
    shell.rotation.set(frozen * .13, frozen * .24, frozen * .08); heart.rotation.set(-frozen * .3, frozen * .48, frozen * .2);
    heart.scale.setScalar(1 + Math.sin(frozen * 3.2) * .08 + forward * .7);
    coreRings.forEach((ring, i) => { ring.rotation.x = i * .8 + frozen * (.2 + i * .05); ring.rotation.y = i * .65 + frozen * (i % 2 ? -.35 : .3); });
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2 + frozen * .3; const r = 1.65 + seeded(11, i) * .9;
      dummy.position.set(Math.cos(a) * r, Math.sin(a * 2 + i) * .8, Math.sin(a) * r); dummy.scale.setScalar(.6 + seeded(15, i)); dummy.rotation.set(a, a * 2, 0); dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
    panels.forEach((panel, i) => {
      panel.position.copy(destinations[i]).multiplyScalar(unfold); panel.position.z += core.position.z + (i === 2 ? .02 : 0);
      panel.scale.setScalar(.18 + unfold * .82); panel.lookAt(camera.position);
      const material = panel.material as THREE.MeshBasicMaterial;
      material.opacity = unfold * (1 - smooth(segment(t, 9.5, 10.6))) * (i === 1 ? 1 - rewrite : i === 2 ? rewrite : 1);
    });
    (requestId.material as THREE.SpriteMaterial).opacity = .45 + unfold * .55;
    for (let i = 0; i < wsCount; i++) {
      const side = i % 2 ? 1 : -1; const z = 25 - ((i * 2.71 + t * (i % 3 ? 4.2 : -2.4) + 160) % 75);
      dummy.position.set(side * (6 + seeded(22, i) * 7), (seeded(24, i) - .5) * 12, z);
      dummy.rotation.set(0, i % 3 ? 0 : Math.PI, 0); dummy.scale.set(1 + seeded(27, i) * 2, 1, 1); dummy.updateMatrix(); wsFrames.setMatrixAt(i, dummy.matrix);
    }
    wsFrames.instanceMatrix.needsUpdate = true;
    forwardParticles.count = forward > 0 ? 72 : 0;
    for (let i = 0; i < 72; i++) {
      const travel = forward * 38 - i * .43; const visible = clamp(travel / 2);
      dummy.position.set((seeded(44, i) - .5) * 1.8 * visible, (seeded(45, i) - .5) * 1.8 * visible, -travel);
      dummy.scale.setScalar(visible * (.4 + seeded(46, i))); dummy.rotation.set(t + i, t * .7, i); dummy.updateMatrix(); forwardParticles.setMatrixAt(i, dummy.matrix);
    }
    forwardParticles.instanceMatrix.needsUpdate = true;
    (forwardLabel.material as THREE.SpriteMaterial).opacity = smooth(segment(t, 9.35, 9.7)) * (1 - smooth(segment(t, 11, 12)));
    forwardLabel.position.z = core.position.z + 2; forwardLabel.scale.setScalar(1 + forward * .35);
    (wsLabel.material as THREE.SpriteMaterial).opacity = .35 + Math.sin(t) * .08;
    (tlsLabel.material as THREE.SpriteMaterial).opacity = 1 - unfold * .7;
    (stars.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    coreLight.position.set(0, 0, core.position.z + 1); coreLight.intensity = 40 + forward * 100;
    tlsLight.position.set(Math.sin(t * .5) * 4, 3, 7 - (t * 3 % 25));
  }

  return {scene, camera, update, dispose: () => disposeTree(scene)};
}
