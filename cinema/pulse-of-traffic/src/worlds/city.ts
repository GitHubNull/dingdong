import * as THREE from 'three';
import type {FilmWorld, FrameContext} from '../film/types';
import {inOutCubic, outCubic, seeded, segment, smooth} from '../film/easing';
import {addStudioLights, createParticleField, disposeTree, glowMaterial, makeLabel, obsidianMaterial} from '../three/materials';

interface Tower {x: number; z: number; w: number; d: number; h: number; delay: number}

function environmentTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#28435a'); sky.addColorStop(.45, '#0b1725'); sky.addColorStop(1, '#020407');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 7; i++) {
    const x = 45 + i * 155; const beam = ctx.createLinearGradient(x - 50, 0, x + 50, 0);
    beam.addColorStop(0, 'rgba(0,0,0,0)'); beam.addColorStop(.5, i % 2 ? 'rgba(90,220,220,.8)' : 'rgba(255,201,110,.85)'); beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam; ctx.fillRect(x - 50, 40, 100, 300);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

function towerGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-.42, -.5); s.lineTo(.42, -.5); s.lineTo(.5, -.42); s.lineTo(.5, .42);
  s.lineTo(.42, .5); s.lineTo(-.42, .5); s.lineTo(-.5, .42); s.lineTo(-.5, -.42); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {depth: 1, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 1});
  g.rotateX(Math.PI / 2); g.translate(0, 1, 0);
  return g;
}

export function createCityWorld(): FilmWorld {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#02040a');
  scene.fog = new THREE.FogExp2('#050914', .018);
  const environment = environmentTexture();
  scene.environment = environment;
  scene.environmentIntensity = .8;
  const camera = new THREE.PerspectiveCamera(44, 2560 / 1080, .1, 240);
  addStudioLights(scene, 2.0);
  scene.add(new THREE.AmbientLight('#61758a', .42));

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshStandardMaterial({
    color: '#090e17', metalness: .92, roughness: .3, emissive: '#111d29', emissiveIntensity: .48,
  }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.08; scene.add(ground);
  const grid = new THREE.GridHelper(150, 75, '#28404b', '#111b28');
  grid.position.y = -.045; (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = .3; scene.add(grid);

  const towers: Tower[] = [];
  for (let iz = -6; iz <= 5; iz++) for (let ix = -5; ix <= 5; ix++) {
    if (Math.abs(ix) < 1 || (Math.abs(ix) === 1 && iz % 3 === 0)) continue;
    const x = ix * 4.15 + (seeded(7, towers.length) - .5) * .7;
    const z = iz * 4.3 + (seeded(9, towers.length) - .5) * .8;
    const h = 4 + Math.pow(seeded(12, towers.length), 1.7) * 19 + Math.max(0, -z - 5) * .13;
    towers.push({x, z, w: 1.65 + seeded(15, towers.length) * 1.25, d: 1.7 + seeded(18, towers.length) * 1.1, h, delay: Math.hypot(x, z + 5) * .038});
  }
  const cityMaterial = obsidianMaterial('#36220c');
  cityMaterial.color.set('#2c4056');
  cityMaterial.metalness = .72;
  cityMaterial.roughness = .24;
  cityMaterial.emissive.set('#1c2a39');
  cityMaterial.emissiveIntensity = .35;
  const buildings = new THREE.InstancedMesh(towerGeometry(), cityMaterial, towers.length);
  buildings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(buildings);
  const dummy = new THREE.Object3D();
  towers.forEach((tower, i) => buildings.setColorAt(i, new THREE.Color().setHSL(.58 + seeded(31, i) * .045, .16, .72 + seeded(32, i) * .2)));

  const crowns = new THREE.InstancedMesh(new THREE.CylinderGeometry(.5, .62, .12, 6), glowMaterial('#dca854', .65), towers.length);
  crowns.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(crowns);
  const windowData: {x: number; y: number; z: number; ry: number}[] = [];
  towers.forEach((tower, i) => {
    const rows = Math.min(12, Math.floor(tower.h / 1.15));
    for (let row = 1; row < rows; row++) for (let col = -1; col <= 1; col++) {
      if (seeded(52 + row, i * 4 + col) < .32) continue;
      windowData.push({x: tower.x + col * tower.w * .23, y: row * 1.03, z: tower.z + tower.d * .515, ry: 0});
      if (row % 2 === 0) windowData.push({x: tower.x + tower.w * .515, y: row * 1.03, z: tower.z + col * tower.d * .23, ry: Math.PI / 2});
    }
  });
  const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(.18, .13, .025), glowMaterial('#f5c46e', .8), windowData.length);
  windowData.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.ry, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); windows.setMatrixAt(i, dummy.matrix);
    windows.setColorAt(i, new THREE.Color(i % 7 === 0 ? '#60d9d5' : '#f0b75d'));
  });
  scene.add(windows);

  const roadCount = 68;
  const roads = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .035, 1), new THREE.MeshStandardMaterial({color: '#070b12', metalness: .8, roughness: .38, emissive: '#12212a', emissiveIntensity: .45}), roadCount);
  for (let i = 0; i < roadCount; i++) {
    const cross = i >= 48;
    dummy.position.set(cross ? 0 : 0, 0, cross ? (i - 54) * 8.4 : (i - 24) * 2.2);
    dummy.scale.set(cross ? 48 : 5.6, 1, cross ? 2.2 : 2.16); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); roads.setMatrixAt(i, dummy.matrix);
  }
  scene.add(roads);
  const laneCount = 72;
  const lanes = new THREE.InstancedMesh(new THREE.BoxGeometry(.075, .025, 1.05), glowMaterial('#e9b85f', .9), laneCount);
  lanes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(lanes);

  const rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.975, 1, 128), glowMaterial(i % 2 ? '#65dcd7' : '#f2bd62', .5));
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, .025 + i * .004, -5); scene.add(ring); rings.push(ring);
  }
  const hero = new THREE.Group(); hero.position.set(0, 0, -22); scene.add(hero);
  const heroMat = obsidianMaterial('#2b1b08');
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 2.25, 25, 6, 5), heroMat); shaft.position.y = 12.5; hero.add(shaft);
  for (let i = 0; i < 7; i++) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.65 - i * .07, .035, 6, 48), glowMaterial(i % 2 ? '#65e2dc' : '#efbd68'));
    collar.rotation.x = Math.PI / 2; collar.position.y = 5 + i * 3; hero.add(collar);
  }
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(.72, 1), glowMaterial('#ffe0a0')); beacon.position.y = 26; hero.add(beacon);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(.025, .15, 5, 8), glowMaterial('#efbd68')); spire.position.y = 28.4; hero.add(spire);

  const title = makeLabel('黑曜石协议城市  /  OBSIDIAN', '#f4d59a', 49, 1100);
  title.position.set(-12, 13, -12); title.scale.multiplyScalar(1.25); scene.add(title);
  const subtitle = makeLabel('每一次连接，都从一束脉冲开始', '#9fc9cc', 42, 1000);
  subtitle.position.set(10, 5, -15); scene.add(subtitle);
  const dust = createParticleField(850, 70, 81, '#eac783'); dust.position.y = 12; scene.add(dust);
  const goldLight = new THREE.PointLight('#ffbd5e', 45, 30, 1.7); scene.add(goldLight);
  const cyanLight = new THREE.PointLight('#52ddd9', 32, 25, 1.7); scene.add(cyanLight);
  const target = new THREE.Vector3();

  function update(ctx: FrameContext) {
    const t = ctx.progress * 8;
    camera.aspect = ctx.width / ctx.height; camera.updateProjectionMatrix();
    const rise = inOutCubic(segment(t, .8, 7.6));
    camera.position.set(-5.5 + rise * 28 + Math.sin(t * .32) * .8, 1.25 + rise * 31, 27 + rise * 17);
    target.set(rise * 2 - 1, 5.8 - rise * 2.5, -9 - rise * 5); camera.lookAt(target);
    cityMaterial.emissiveIntensity = .12 + smooth(segment(t, .4, 4)) * .42;
    towers.forEach((tower, i) => {
      const wake = outCubic(segment(t, .25 + tower.delay, 2.1 + tower.delay));
      const breathe = 1 + Math.sin(t * 1.1 + i) * .002 * wake;
      dummy.position.set(tower.x, 0, tower.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(tower.w, Math.max(.025, tower.h * wake * breathe), tower.d); dummy.updateMatrix(); buildings.setMatrixAt(i, dummy.matrix);
      dummy.position.set(tower.x, tower.h * wake + .07, tower.z); dummy.scale.set(tower.w * .66, wake, tower.d * .66); dummy.updateMatrix(); crowns.setMatrixAt(i, dummy.matrix);
    });
    buildings.instanceMatrix.needsUpdate = true; crowns.instanceMatrix.needsUpdate = true;
    windows.count = Math.floor(windowData.length * smooth(segment(t, 1.2, 5.2)));
    (windows.material as THREE.MeshBasicMaterial).opacity = .45 + Math.sin(t * 2.2) * .12;
    for (let i = 0; i < laneCount; i++) {
      const lane = i % 4; const z = 29 - ((i * 3.17 + t * (lane < 2 ? 5.5 : -3.2) + 120) % 58);
      dummy.position.set((lane - 1.5) * 1.18, .045, z); dummy.scale.set(1, 1, .65 + seeded(4, i)); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); lanes.setMatrixAt(i, dummy.matrix);
    }
    lanes.instanceMatrix.needsUpdate = true;
    rings.forEach((ring, i) => {
      const r = 1 + ((t * 5.4 + i * 8) % 32); ring.scale.setScalar(r);
      ring.material.opacity = smooth(segment(t, .1, 1)) * (1 - r / 34) * .48;
    });
    hero.scale.y = .08 + .92 * outCubic(segment(t, 1.4, 4.8));
    hero.rotation.y = Math.sin(t * .22) * .08; beacon.rotation.y = t * .8; beacon.rotation.x = t * .37;
    beacon.scale.setScalar(1 + Math.sin(t * 3) * .12);
    (title.material as THREE.SpriteMaterial).opacity = smooth(segment(t, .8, 2)) * (1 - smooth(segment(t, 5.8, 7.4)));
    (subtitle.material as THREE.SpriteMaterial).opacity = smooth(segment(t, 3.6, 5)) * .8;
    (dust.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    goldLight.position.set(Math.sin(t * .6) * 5, 1.1, 19 - ((t * 8) % 48)); goldLight.intensity = 22 + smooth(segment(t, 0, 2)) * 38;
    cyanLight.position.set(-8 + Math.sin(t * .4) * 4, 7 + rise * 9, -13); cyanLight.intensity = 12 + rise * 30;
  }

  return {scene, camera, update, dispose: () => { environment.dispose(); disposeTree(scene); }};
}
