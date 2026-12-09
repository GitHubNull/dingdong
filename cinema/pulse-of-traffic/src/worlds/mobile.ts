import * as THREE from 'three';
import type {FilmWorld, FrameContext} from '../film/types';
import {clamp, outCubic, seeded, segment, smooth} from '../film/easing';
import {DEMO} from '../content/demo';
import {addStudioLights, createParticleField, disposeTree, glowMaterial, makeLabel, obsidianMaterial} from '../three/materials';

function roundedShape(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = -w / 2; const y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}

function screenTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#061019'; c.fillRect(0, 0, 512, 1024);
  const g = c.createRadialGradient(256, 420, 10, 256, 420, 420); g.addColorStop(0, '#173b42'); g.addColorStop(1, '#050910');
  c.fillStyle = g; c.fillRect(12, 12, 488, 1000);
  c.textAlign = 'center'; c.fillStyle = '#f0c777'; c.font = '600 54px "Noto Sans CJK SC", sans-serif'; c.fillText('叮咚', 256, 106);
  c.fillStyle = '#8bded8'; c.font = '22px monospace'; c.fillText('ANDROID  /  SECURE TUNNEL', 256, 150);
  c.strokeStyle = '#28515b'; c.lineWidth = 2; c.strokeRect(48, 202, 416, 500);
  c.fillStyle = '#bfd5d8'; c.font = '25px "Noto Sans CJK SC", sans-serif'; c.fillText('星点连接矩阵', 256, 755);
  c.fillStyle = '#efbd68'; c.font = '24px monospace'; c.fillText('192.0.2.10 : 8888', 256, 827);
  c.fillStyle = '#76a4aa'; c.font = '19px monospace'; c.fillText('CA CHECK  ·  TCP / IPv4', 256, 870);
  c.fillStyle = '#62e6df'; c.fillRect(152, 934, 208, 5);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

export function createMobileWorld(): FilmWorld {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#02070d');
  scene.fog = new THREE.FogExp2('#041019', .021);
  const camera = new THREE.PerspectiveCamera(43, 2560 / 1080, .1, 180);
  addStudioLights(scene, 1.15);
  const phone = new THREE.Group(); phone.position.set(-4.6, .8, 0); scene.add(phone);
  const bodyGeometry = new THREE.ExtrudeGeometry(roundedShape(3.75, 7.5, .52), {depth: .28, bevelEnabled: true, bevelSize: .09, bevelThickness: .07, bevelSegments: 3});
  bodyGeometry.translate(0, 0, -.14);
  const body = new THREE.Mesh(bodyGeometry, obsidianMaterial('#09262b')); phone.add(body);
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeometry, 28), new THREE.LineBasicMaterial({color: '#ba9656', transparent: true, opacity: .65})); phone.add(rim);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.85), new THREE.MeshBasicMaterial({map: screenTexture(), transparent: true})); screen.position.z = .235; phone.add(screen);
  const speaker = new THREE.Mesh(new THREE.CapsuleGeometry(.035, .38, 4, 8), glowMaterial('#5b858a', .6)); speaker.rotation.z = Math.PI / 2; speaker.position.set(0, 3.37, .26); phone.add(speaker);
  const cameraLens = new THREE.Mesh(new THREE.CircleGeometry(.065, 20), glowMaterial('#62e6df', .8)); cameraLens.position.set(.48, 3.37, .27); phone.add(cameraLens);
  for (const y of [1.1, 1.8]) {
    const button = new THREE.Mesh(new THREE.CapsuleGeometry(.045, .42, 3, 6), new THREE.MeshStandardMaterial({color: '#78603a', metalness: .9, roughness: .25}));
    button.position.set(1.94, y, 0); phone.add(button);
  }

  const cells: {x: number; y: number; order: number}[] = [];
  const finder = (x: number, y: number, ox: number, oy: number) => {
    const dx = x - ox; const dy = y - oy;
    if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false;
    return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
  };
  for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) {
    const fixed = finder(x, y, 0, 0) || finder(x, y, 18, 0) || finder(x, y, 0, 18);
    const reserved = (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16);
    if (fixed || (!reserved && seeded(91, x + y * 25) > .51)) cells.push({x: (x - 12) * .083, y: (12 - y) * .083 + .55, order: (x + y + seeded(92, x * 25 + y) * 9) / 57});
  }
  const qr = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.047, 0), glowMaterial('#b9fff4', .95), cells.length);
  qr.position.z = .29; qr.instanceMatrix.setUsage(THREE.DynamicDrawUsage); phone.add(qr);
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(2.35, .025), glowMaterial('#efbd68', .85)); scan.position.z = .32; phone.add(scan);
  const phoneHalo = new THREE.Mesh(new THREE.TorusGeometry(4.3, .018, 4, 128), glowMaterial('#4ddbd5', .35)); phoneHalo.position.z = -.4; phone.add(phoneHalo);
  const phoneLabel = makeLabel('手机星座  /  MOBILE CONSTELLATION', '#c8eeea', 38, 1100); phoneLabel.position.set(0, 4.65, 0); phone.add(phoneLabel);

  const crystalConfigs = [
    {name: '代理  ·  192.0.2.10:8888', p: new THREE.Vector3(-.6, 4.25, -.5), color: '#62e6df'},
    {name: 'CA  ·  指纹校验 / 安装引导', p: new THREE.Vector3(3.0, 3.35, -1), color: '#efbd68'},
    {name: '指纹  ·  80:00:EC:07', p: new THREE.Vector3(4.7, .65, 0), color: '#8ed9ff'},
    {name: '昵称  ·  月见·A1', p: new THREE.Vector3(2.0, -1.65, 1), color: '#d4b4ff'},
  ];
  const crystals = crystalConfigs.map((config, i) => {
    const group = new THREE.Group(); group.position.copy(config.p); scene.add(group);
    const shell = new THREE.Mesh(new THREE.OctahedronGeometry(.72, 1), new THREE.MeshPhysicalMaterial({color: config.color, metalness: .25, roughness: .12, transparent: true, opacity: .38, transmission: .35, emissive: config.color, emissiveIntensity: .45})); group.add(shell);
    const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(.91, 1), new THREE.MeshBasicMaterial({color: config.color, wireframe: true, transparent: true, opacity: .32})); group.add(wire);
    const center = new THREE.Mesh(new THREE.OctahedronGeometry(.24, 0), glowMaterial(config.color)); group.add(center);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.08, .018, 4, 64), glowMaterial(config.color, .6)); orbit.rotation.x = .8 + i * .2; group.add(orbit);
    const label = makeLabel(config.name, config.color, 38, 850); label.position.y = -1.25; label.scale.multiplyScalar(.75); group.add(label);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-3.2, 1.2, -.4), config.p.clone().add(new THREE.Vector3(-1, 0, -2)), config.p);
    const link = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, .012, 4, false), glowMaterial(config.color, .22)); scene.add(link);
    return {group, shell, wire, center, orbit, label, link};
  });

  const nodePositions = [new THREE.Vector3(-8, -4.25, 1), new THREE.Vector3(-4, -4.75, 0), new THREE.Vector3(0, -4.15, -1), new THREE.Vector3(4, -4.7, 0), new THREE.Vector3(8, -3.85, 1)];
  const nodes = DEMO.mobileSteps.map((name, i) => {
    const group = new THREE.Group(); group.position.copy(nodePositions[i]); scene.add(group);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.65, .9, .18, 6), obsidianMaterial('#0c3034')); group.add(base);
    const inner = new THREE.Mesh(i === 4 ? new THREE.BoxGeometry(.65, .75, .55) : new THREE.DodecahedronGeometry(.38, 0), new THREE.MeshStandardMaterial({color: i === 4 ? '#b18138' : '#2b7c80', metalness: .75, roughness: .25, emissive: i === 4 ? '#ef9f31' : '#20a7a5', emissiveIntensity: .8})); inner.position.y = .55; group.add(inner);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.83, .025, 4, 48), glowMaterial(i === 4 ? '#efbd68' : '#62e6df', .8)); ring.rotation.x = Math.PI / 2; ring.position.y = .15; group.add(ring);
    if (i === 4) for (let r = 0; r < 3; r++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(.45, .035, .02), glowMaterial('#ffe0a0')); slot.position.set(0, .38 + r * .18, .29); group.add(slot);
    }
    const label = makeLabel(name, i === 4 ? '#f5cf83' : '#b3e4e2', 39, 720); label.position.y = -.75; label.scale.multiplyScalar(.7); group.add(label);
    return {group, inner, ring, label};
  });
  const paths: {curve: THREE.QuadraticBezierCurve3; material: THREE.MeshBasicMaterial}[] = [];
  for (let i = 0; i < 4; i++) {
    const a = nodePositions[i]; const b = nodePositions[i + 1];
    const mid = a.clone().lerp(b, .5).add(new THREE.Vector3(0, .75, i % 2 ? 1 : -1));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b); const geometry = new THREE.TubeGeometry(curve, 64, .035, 6, false);
    const base = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({color: '#173d47', transparent: true, opacity: .55})); scene.add(base);
    const material = glowMaterial(i === 3 ? '#efbd68' : '#62e6df', .8); const light = new THREE.Mesh(geometry, material); scene.add(light); paths.push({curve, material});
  }
  const packets = new THREE.InstancedMesh(new THREE.SphereGeometry(.065, 6, 6), glowMaterial('#d2fff7', .95), 80);
  packets.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(packets);
  const dummy = new THREE.Object3D();
  const grid = new THREE.GridHelper(70, 35, '#1d5158', '#102831'); grid.position.y = -5.65;
  (grid.material as THREE.Material).transparent = true; (grid.material as THREE.Material).opacity = .25; scene.add(grid);
  const title = makeLabel('从 VpnService 到桌面代理，一条可看见的信任光路', '#d6e8df', 40, 1300); title.position.set(2.8, 6, -2); scene.add(title);
  const stars = createParticleField(900, 65, 201, '#80ded8'); scene.add(stars);
  const flowLight = new THREE.PointLight('#72fff1', 60, 15, 1.7); scene.add(flowLight);
  const phoneLight = new THREE.PointLight('#efbd68', 40, 17, 1.8); scene.add(phoneLight);
  const look = new THREE.Vector3();

  function update(ctx: FrameContext) {
    const t = ctx.progress * 12; camera.aspect = ctx.width / ctx.height; camera.updateProjectionMatrix();
    const dolly = smooth(segment(t, 0, 12)); const angle = -.08 + Math.sin(t / 12 * Math.PI) * .2;
    camera.position.set(Math.sin(angle) * (24 - dolly * 3), 1.2 + Math.sin(t * .25) * .6, Math.cos(angle) * (24 - dolly * 3));
    look.set(0, -.1, 0); camera.lookAt(look);
    phone.position.y = .8 + Math.sin(t * .72) * .22; phone.rotation.set(-.06 + Math.sin(t * .35) * .035, .26 + Math.sin(t * .3) * .14, Math.sin(t * .45) * .025);
    phoneHalo.rotation.z = t * .09; phoneHalo.scale.setScalar(1 + Math.sin(t) * .025);
    cells.forEach((cell, i) => {
      const reveal = outCubic(segment(t, .7 + cell.order * 2.2, 1.25 + cell.order * 2.2));
      dummy.position.set(cell.x, cell.y, 0); dummy.rotation.set(t * .2 + i, i * .4, 0); dummy.scale.setScalar(reveal * (.8 + Math.sin(t * 2 + i) * .14)); dummy.updateMatrix(); qr.setMatrixAt(i, dummy.matrix);
    });
    qr.instanceMatrix.needsUpdate = true;
    scan.position.y = -1.4 + ((t * .65) % 1) * 3.9; scan.visible = t < 4;
    crystals.forEach((crystal, i) => {
      const reveal = smooth(segment(t, 2.7 + i * .5, 3.8 + i * .5)); crystal.group.scale.setScalar(reveal);
      crystal.group.position.y = crystalConfigs[i].p.y + Math.sin(t * .8 + i * 1.7) * .18;
      crystal.shell.rotation.set(t * .2 + i, t * .34, i); crystal.wire.rotation.y = -t * .22; crystal.center.rotation.y = t;
      crystal.orbit.rotation.z = t * (i % 2 ? -.35 : .35); crystal.center.scale.setScalar(1 + Math.sin(t * 2.4 + i) * .15);
      (crystal.label.material as THREE.SpriteMaterial).opacity = reveal; (crystal.link.material as THREE.MeshBasicMaterial).opacity = reveal * .22;
    });
    nodes.forEach((node, i) => {
      const reveal = outCubic(segment(t, 3.9 + i * .75, 4.8 + i * .75)); node.group.scale.setScalar(reveal);
      node.inner.rotation.y = t * (i % 2 ? -.45 : .45); node.inner.position.y = .55 + Math.sin(t * 1.2 + i) * .09;
      node.ring.rotation.z = t * .3; (node.label.material as THREE.SpriteMaterial).opacity = reveal;
    });
    paths.forEach((path, i) => { path.material.opacity = smooth(segment(t, 4.2 + i * .9, 5.2 + i * .9)) * .78; });
    for (let i = 0; i < 80; i++) {
      const pathIndex = Math.floor(i / 20); const active = smooth(segment(t, 4.5 + pathIndex * .9, 5.2 + pathIndex * .9));
      const u = (t * .3 + (i % 20) / 20 + pathIndex * .13) % 1; const p = paths[pathIndex].curve.getPoint(u);
      dummy.position.copy(p); dummy.scale.setScalar(active * (.45 + .55 * Math.sin(u * Math.PI))); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); packets.setMatrixAt(i, dummy.matrix);
    }
    packets.instanceMatrix.needsUpdate = true;
    const flow = clamp((t - 4.4) / 5.8) * 4; const pathIndex = Math.min(3, Math.floor(flow));
    flowLight.position.copy(paths[pathIndex].curve.getPoint(clamp(flow - pathIndex))); flowLight.intensity = 25 + smooth(segment(t, 4, 6)) * 55;
    phoneLight.position.set(phone.position.x, phone.position.y + 1, 3); phoneLight.intensity = 22 + Math.sin(t * 1.4) * 8;
    (title.material as THREE.SpriteMaterial).opacity = smooth(segment(t, 1.2, 2.6)) * .85;
    (phoneLabel.material as THREE.SpriteMaterial).opacity = .55 + Math.sin(t * .7) * .15;
    (stars.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
  }

  return {scene, camera, update, dispose: () => disposeTree(scene)};
}
