import * as THREE from 'three';
import type {FilmWorld} from '../film/types';
import {clamp, mix, pulse, segment, smooth, smoother} from '../film/easing';
import {addStudioLights, createParticleField, disposeTree, glowMaterial, lineMaterial, makeLabel, obsidianMaterial} from '../three/materials';

const LANES = 6;
const LANE_Y = [-2.5, -1.5, -.5, .5, 1.5, 2.5];

function panelTexture(title: string, lines: string[], accent: string, result = false) {
  const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 900;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#071019'; ctx.fillRect(0, 0, 1200, 900);
  const glow = ctx.createLinearGradient(0, 0, 1200, 0);
  glow.addColorStop(0, accent); glow.addColorStop(1, 'rgba(20,50,60,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 1200, 5);
  ctx.fillStyle = accent; ctx.font = '600 34px "Noto Sans CJK SC", sans-serif'; ctx.fillText(title, 64, 78);
  ctx.fillStyle = '#52636a'; ctx.font = '22px "Noto Sans Mono CJK SC", monospace';
  ctx.fillText(result ? 'LIVE / MEMORY ONLY' : 'GO / ATTACK SCRIPT', 64, 119);
  lines.forEach((line, i) => {
    const y = 180 + i * (result ? 91 : 112);
    if (result) {
      ctx.fillStyle = i === 2 ? 'rgba(239,116,116,.12)' : 'rgba(255,255,255,.035)'; ctx.fillRect(54, y - 42, 1092, 67);
      ctx.fillStyle = i === 2 ? '#ef7474' : i % 2 ? '#62e6df' : '#efbd68'; ctx.fillRect(54, y - 42, 5, 67);
    }
    ctx.fillStyle = i === 2 && result ? '#ef9a9a' : '#c8d4d4';
    ctx.font = `${result ? 27 : 30}px "Noto Sans Mono CJK SC", monospace`; ctx.fillText(line, 82, y);
  });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makePanel(title: string, lines: string[], accent: string, result = false) {
  const group = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(6.1, 4.6, .18), obsidianMaterial('#12232a'));
  group.add(plate);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5.85, 4.38), new THREE.MeshBasicMaterial({map: panelTexture(title, lines, accent, result), transparent: true}));
  face.position.z = .101; group.add(face);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(plate.geometry), lineMaterial(accent, .32)); group.add(edge);
  return group;
}

export function createHammerWorld(): FilmWorld {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#02060a');
  scene.fog = new THREE.FogExp2('#030a10', .013);
  const camera = new THREE.PerspectiveCamera(46, 2560 / 1080, .1, 160);
  addStudioLights(scene, .9);
  scene.add(new THREE.AmbientLight('#34505b', .35));
  const particles = createParticleField(360, 44, 84, '#d6ba7a'); scene.add(particles);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 45), obsidianMaterial('#0b1d24'));
  floor.material.roughness = .58; floor.material.metalness = .42;
  floor.rotation.x = -Math.PI / 2; floor.position.y = -4.2; scene.add(floor);
  const grid = new THREE.GridHelper(60, 40, '#173c43', '#0b1820'); grid.position.y = -4.16;
  (grid.material as THREE.Material).transparent = true; (grid.material as THREE.Material).opacity = .26; scene.add(grid);

  const script = makePanel('GO  /  ATTACK', ['func Attack() {', '  hammer.SetPipeline(8)', '  hammer.Queue(req, cb)', '}'], '#efbd68');
  script.position.set(-9.2, .25, 0); scene.add(script);
  const scriptCaption = makeLabel('脚本声明战术', '#e8c98e', 40, 600); scriptCaption.scale.set(4.4, 1.1, 1);
  scriptCaption.position.set(-9.2, 3.35, 0); scene.add(scriptCaption);

  const bridge = new THREE.Group(); bridge.position.set(-4.4, 0, 0); scene.add(bridge);
  const bridgeRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, .04, 6, 72), glowMaterial('#62e6df', .65)); bridge.add(bridgeRing);
  const bridgeInner = new THREE.Mesh(new THREE.TorusGeometry(1.12, .018, 5, 64), glowMaterial('#efbd68', .4)); bridge.add(bridgeInner);
  const bridgeLabel = makeLabel('JSONL  双工', '#a2eeea', 43, 600); bridgeLabel.scale.set(4.2, 1.1, 1);
  bridgeLabel.position.y = 2.25; bridge.add(bridgeLabel);
  const bridgeSub = makeLabel('stdin  ⇄  stdout', '#6f9299', 32, 600); bridgeSub.scale.set(4.1, 1, 1);
  bridgeSub.position.y = -2.05; bridge.add(bridgeSub);

  const engine = new THREE.Group(); engine.position.set(.3, 0, 0); scene.add(engine);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2), new THREE.MeshStandardMaterial({color: '#4b3519', metalness: .75, roughness: .25, emissive: '#b16a20', emissiveIntensity: .55}));
  engine.add(core);
  const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.65, 1), new THREE.MeshBasicMaterial({color: '#efbd68', wireframe: true, transparent: true, opacity: .12})); engine.add(cage);
  const engineRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2 + i * .23, .025, 5, 80), glowMaterial(i === 1 ? '#62e6df' : '#efbd68', .55));
    ring.rotation.set(i * .32, i * .25, i * .5); engine.add(ring); engineRings.push(ring);
  }
  const engineLabel = makeLabel('RUST  ·  TOKIO', '#f3cf8e', 44, 650); engineLabel.scale.set(4.6, 1.1, 1);
  engineLabel.position.y = 3.1; engine.add(engineLabel);
  const requestLabel = makeLabel('REQ-042', '#f6e4bd', 35, 450); requestLabel.scale.set(3, .9, 1);
  requestLabel.position.set(0, 0, 1.4); engine.add(requestLabel);

  const results = makePanel('HAMMER  /  RESULTS', [
    '200     1.2 KB      18 ms', '200     1.2 KB      21 ms', '409     312 B       17 ms',
    '200     1.2 KB      19 ms', 'AVG 19 ms   MAX 23 ms   RPS —',
  ], '#62e6df', true);
  results.position.set(9.2, .25, 0); scene.add(results);
  const resultCaption = makeLabel('标色  ·  ISSUE  ·  统计', '#a9e5e0', 39, 800); resultCaption.scale.set(5.6, 1.1, 1);
  resultCaption.position.set(9.2, 3.35, 0); scene.add(resultCaption);
  const resultNote = makeLabel('HTTP/1.1  ·  结果仅内存', '#d3bb8c', 32, 700); resultNote.scale.set(4.8, .95, 1);
  resultNote.position.set(9.2, -3.15, 0); scene.add(resultNote);

  const laneMaterials: THREE.MeshBasicMaterial[] = [];
  const lanePackets: THREE.Mesh[][] = [];
  LANE_Y.forEach((y, lane) => {
    const color = lane === 2 ? '#e89778' : lane % 2 ? '#62e6df' : '#efbd68';
    const material = glowMaterial(color, .18); laneMaterials.push(material);
    const left = new THREE.Mesh(new THREE.BoxGeometry(6.8, .022, .025), material); left.position.set(-4.6, y, 0); scene.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(7.2, .022, .025), material); right.position.set(5.4, y, 0); scene.add(right);
    const packets: THREE.Mesh[] = [];
    for (let slot = 0; slot < 4; slot++) {
      const packet = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .28, 3, 6), glowMaterial(color, .85));
      packet.rotation.z = Math.PI / 2; scene.add(packet); packets.push(packet);
    }
    lanePackets.push(packets);
    const label = makeLabel(`VU ${lane + 1}`, '#70888d', 26, 300); label.scale.set(2.1, .75, 1);
    label.position.set(3.2, y + .22, 0); scene.add(label);
  });
  const pipelineLabel = makeLabel('连接池  →  按序写入  /  按序读取', '#9bb9b9', 34, 1000);
  pipelineLabel.scale.set(6.6, 1, 1); pipelineLabel.position.set(4.4, -3.55, 0); scene.add(pipelineLabel);
  const duplex: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const packet = new THREE.Mesh(new THREE.BoxGeometry(.22, .1, .1), glowMaterial(i % 2 ? '#62e6df' : '#efbd68'));
    scene.add(packet); duplex.push(packet);
  }
  const target = new THREE.Vector3();

  return {
    scene, camera,
    update(context) {
      const t = context.localTime;
      const open = smoother(segment(t, 0, 2.2));
      const connected = smooth(segment(t, 2.5, 5));
      const running = smooth(segment(t, 5.5, 8));
      const delivering = smooth(segment(t, 9, 12.5));
      particles.material.uniforms.uTime.value = t;
      script.scale.setScalar(.88 + open * .12);
      script.position.y = .25 + Math.sin(t * .55) * .07;
      scriptCaption.material.opacity = .35 + open * .65;
      bridgeRing.rotation.z = t * .12; bridgeInner.rotation.z = -t * .18;
      bridge.scale.setScalar(.86 + connected * .14);
      core.rotation.set(t * .12, t * .32, 0); cage.rotation.set(-t * .08, -t * .18, 0);
      engine.scale.setScalar(.85 + connected * .15 + pulse(t, 6, .4) * .06);
      engineRings.forEach((ring, i) => { ring.rotation.z = t * (i % 2 ? -.2 : .16) + i * .5; });
      laneMaterials.forEach((material, i) => { material.opacity = .1 + running * .38 + Math.sin(t * 1.4 - i * .4) * .025; });
      lanePackets.forEach((packets, lane) => packets.forEach((packet, slot) => {
        const q = (t * .2 + slot / 4 + lane * .043) % 1;
        const inbound = slot % 2 === 0;
        const x = inbound ? mix(-7.1, 9, q) : mix(9, -7.1, q);
        packet.position.set(x, LANE_Y[lane], .06 + slot * .025);
        packet.scale.setScalar((.25 + running * .75) * (inbound ? 1 : delivering));
      }));
      duplex.forEach((packet, i) => {
        const q = (t * .32 + i / duplex.length) % 1;
        const forward = i % 2 === 0;
        packet.position.set(forward ? mix(-6.2, -1.3, q) : mix(-1.3, -6.2, q), forward ? .45 : -.45, .2);
        packet.scale.setScalar(connected);
      });
      results.scale.setScalar(.9 + delivering * .1);
      resultCaption.material.opacity = .25 + delivering * .75;
      resultNote.material.opacity = .4 + delivering * .6;
      pipelineLabel.material.opacity = .25 + running * .75;
      const dolly = smoother(segment(t, 0, 10));
      const focus = smooth(segment(t, 6.5, 12.5));
      camera.position.set(mix(-6.5, .8, dolly), mix(2.8, 4.8, dolly) + Math.sin(t * .3) * .1, mix(14.5, 17.5, dolly));
      target.set(mix(-4.5, .4, focus), mix(.35, 0, focus), 0);
      camera.lookAt(target);
      camera.fov = 44 + focus * 1.5; camera.updateProjectionMatrix();
      camera.rotateZ(Math.sin(clamp(t / 16) * Math.PI) * .004);
    },
    dispose() { disposeTree(scene); },
  };
}
