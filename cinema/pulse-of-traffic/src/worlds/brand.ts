import * as THREE from 'three';
import type {FilmWorld} from '../film/types';
import {pulse, segment, smooth, smoother} from '../film/easing';
import {addStudioLights, createParticleField, disposeTree, glowMaterial, INK, lineMaterial, makeLabel, obsidianMaterial} from '../three/materials';
import {COPY_ZH} from '../content/copy.zh-CN';
import {DEMO} from '../content/demo';

const POINTS = 160;

function bellShape() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.38, 2.9);
  shape.bezierCurveTo(-1.1, 2.85, -1.65, 2.15, -1.9, 1.25);
  shape.bezierCurveTo(-2.15, 0.25, -2.25, -0.85, -2.75, -1.55);
  shape.quadraticCurveTo(-3.05, -1.95, -3.65, -2.05);
  shape.lineTo(-3.85, -2.35);
  shape.quadraticCurveTo(0, -2.72, 3.85, -2.35);
  shape.lineTo(3.65, -2.05);
  shape.quadraticCurveTo(3.05, -1.95, 2.75, -1.55);
  shape.bezierCurveTo(2.25, -0.85, 2.15, 0.25, 1.9, 1.25);
  shape.bezierCurveTo(1.65, 2.15, 1.1, 2.85, 0.38, 2.9);
  shape.quadraticCurveTo(0, 3.12, -0.38, 2.9);
  return shape;
}

function setSpriteOpacity(sprite: THREE.Sprite, value: number) {
  (sprite.material as THREE.SpriteMaterial).opacity = value;
}

export function createBrandWorld(): FilmWorld {
  const scene = new THREE.Scene();
  scene.background = INK.clone();
  scene.fog = new THREE.FogExp2('#05070c', 0.022);
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 120);
  addStudioLights(scene, 1.15);
  const goldLight = new THREE.PointLight('#f4bd62', 30, 30, 2);
  goldLight.position.set(0, 3, 6);
  scene.add(goldLight);
  const rimLight = new THREE.PointLight('#5bd9d3', 12, 24, 2);
  rimLight.position.set(-6, 1, -3);
  scene.add(rimLight);

  const heart = new THREE.Group();
  const heartMaterial = new THREE.MeshPhysicalMaterial({
    color: '#21170d', emissive: '#e6a43e', emissiveIntensity: 0.8,
    metalness: 0.78, roughness: 0.17, clearcoat: 1,
    transparent: true,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), heartMaterial);
  heart.add(core);
  const cageMaterial = glowMaterial('#f4c875', 0.42);
  cageMaterial.wireframe = true;
  const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.18, 1), cageMaterial);
  heart.add(cage);
  const request = makeLabel(DEMO.requestId, '#ffe1a0', 62);
  request.position.z = 1.15;
  request.scale.set(3.6, 0.75, 1);
  heart.add(request);
  heart.position.set(0, 0.65, 0.8);
  scene.add(heart);

  const soundRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  for (let i = 0; i < 4; i++) {
    const material = glowMaterial(i % 2 ? '#66e2dc' : '#efbd68', 0.5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.025, 5, 96), material);
    ring.position.copy(heart.position);
    soundRings.push(ring);
    scene.add(ring);
  }

  const shape = bellShape();
  const target = shape.getSpacedPoints(POINTS - 1);
  const bell = new THREE.Group();
  bell.position.y = 0.65;
  const bellMaterial = new THREE.MeshPhysicalMaterial({
    color: '#100e0c', emissive: '#9c641f', emissiveIntensity: 0.32,
    metalness: 0.88, roughness: 0.22, clearcoat: 1,
    clearcoatRoughness: 0.12, transparent: true, opacity: 0,
  });
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
    depth: 0.32, bevelEnabled: true, bevelSegments: 4,
    steps: 1, bevelSize: 0.09, bevelThickness: 0.09, curveSegments: 32,
  }), bellMaterial);
  body.position.z = -0.16;
  bell.add(body);

  const contourPoints = shape.getSpacedPoints(95).map(point => new THREE.Vector3(point.x, point.y, 0.22));
  const contourCurve = new THREE.CatmullRomCurve3(contourPoints, true, 'centripetal');
  const contourMaterial = glowMaterial('#f5c66f', 0);
  const contour = new THREE.Mesh(new THREE.TubeGeometry(contourCurve, 180, 0.035, 7, true), contourMaterial);
  bell.add(contour);
  const innerContour = new THREE.Mesh(new THREE.TubeGeometry(contourCurve, 180, 0.014, 5, true), glowMaterial('#ffe0a0', 0));
  innerContour.scale.set(0.94, 0.94, 1);
  innerContour.position.z = 0.05;
  bell.add(innerContour);
  const crownMaterial = glowMaterial('#f8d38b', 0);
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.075, 8, 48), crownMaterial);
  crown.position.set(0, 3.28, 0.15);
  crown.scale.y = 0.82;
  bell.add(crown);
  const clapper = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), crownMaterial);
  clapper.scale.y = 1.3;
  clapper.position.set(0, -3.02, 0.12);
  bell.add(clapper);
  const lipCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-3.68, -2.3, 0.28),
    new THREE.Vector3(0, -2.72, 0.28),
    new THREE.Vector3(3.68, -2.3, 0.28),
  );
  const lip = new THREE.Mesh(new THREE.TubeGeometry(lipCurve, 64, 0.045, 7, false), crownMaterial);
  bell.add(lip);

  const waveLines: {line: THREE.Line; attribute: THREE.BufferAttribute; material: THREE.LineBasicMaterial; layer: number}[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const positions = new Float32Array(POINTS * 3);
    const geometry = new THREE.BufferGeometry();
    const attribute = new THREE.BufferAttribute(positions, 3);
    geometry.setAttribute('position', attribute);
    const material = lineMaterial(layer === 1 ? '#6ce5df' : '#f2c16c', 0.8);
    const line = new THREE.Line(geometry, material);
    bell.add(line);
    waveLines.push({line, attribute, material, layer});
  }
  const sparkGeometry = new THREE.BufferGeometry();
  const sparkPositions = new Float32Array(POINTS * 3);
  target.forEach((point, i) => {
    sparkPositions[i * 3] = point.x;
    sparkPositions[i * 3 + 1] = point.y;
    sparkPositions[i * 3 + 2] = 0.32;
  });
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMaterial = new THREE.PointsMaterial({color: '#ffe2a4', size: 0.055, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false});
  bell.add(new THREE.Points(sparkGeometry, sparkMaterial));
  scene.add(bell);

  const brand = makeLabel('叮 咚', '#f8d795', 104);
  brand.position.set(0, -4.25, 0.4);
  brand.scale.set(4.7, 0.98, 1);
  scene.add(brand);
  const kicker = makeLabel(COPY_ZH.brand.kicker, '#bda577', 31);
  kicker.position.set(0, -5.05, 0.35);
  kicker.scale.set(4.2, 0.87, 1);
  scene.add(kicker);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 8.4, 0.25, 80), obsidianMaterial());
  base.position.y = -5.65;
  scene.add(base);
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.025, 5, 128), glowMaterial('#dca953', 0.28));
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = -5.5;
  scene.add(baseRing);
  const particles = createParticleField(520, 24, 314, '#eac177');
  particles.position.y = 1;
  scene.add(particles);

  return {
    scene,
    camera,
    update(context) {
      const t = context.localTime;
      const lastBeat = pulse(t, 0.72, 0.1) + pulse(t, 1.08, 0.15) * 0.7;
      const heartFade = 1 - smooth(segment(t, 1.75, 3.1));
      heart.scale.setScalar((1 + lastBeat * 0.24) * Math.max(0.001, heartFade));
      heart.visible = heartFade > 0.002;
      heart.rotation.y = t * 0.28;
      core.rotation.set(t * 0.17, t * 0.25, 0);
      cage.rotation.set(-t * 0.12, -t * 0.2, 0);
      heartMaterial.emissiveIntensity = 0.65 + lastBeat * 2.5;
      heartMaterial.opacity = heartFade;
      cageMaterial.opacity = heartFade * 0.42;
      setSpriteOpacity(request, heartFade);
      soundRings.forEach((ring, i) => {
        const p = segment(t, 0.72 + i * 0.18, 3.2 + i * 0.18);
        ring.visible = p > 0 && p < 1;
        ring.scale.setScalar(1 + smoother(p) * 3.8);
        ring.material.opacity = Math.sin(p * Math.PI) * 0.42;
      });

      const morph = smoother(segment(t, 1.25, 3.85));
      waveLines.forEach(({attribute, material, layer}) => {
        for (let i = 0; i < POINTS; i++) {
          const ratio = i / (POINTS - 1);
          const envelope = Math.sin(ratio * Math.PI);
          const x = -8 + ratio * 16;
          const y = Math.sin(i * 0.34 + layer * 1.7 - t * 4) * envelope * (0.55 - layer * 0.1)
            + Math.sin(i * 0.09 - t * 2) * envelope * 0.22;
          const point = target[i];
          const scale = 1 - layer * 0.045;
          attribute.setXYZ(i,
            THREE.MathUtils.lerp(x, point.x * scale, morph),
            THREE.MathUtils.lerp(y, point.y * scale, morph),
            THREE.MathUtils.lerp((layer - 1) * 0.18, 0.28 + layer * 0.035, morph),
          );
        }
        attribute.needsUpdate = true;
        material.opacity = 0.25 + morph * 0.65;
        material.color.set(morph > 0.82 ? '#f4c873' : layer === 1 ? '#6ce5df' : '#f2c16c');
      });
      const reveal = smoother(segment(t, 2.65, 4.25));
      bellMaterial.opacity = reveal * 0.82;
      bellMaterial.emissiveIntensity = 0.2 + reveal * 0.38 + lastBeat * 0.2;
      contourMaterial.opacity = reveal;
      (innerContour.material as THREE.MeshBasicMaterial).opacity = reveal * 0.65;
      crownMaterial.opacity = reveal;
      sparkMaterial.opacity = reveal * (0.5 + Math.sin(t * 2.2) * 0.18);
      bell.scale.setScalar(0.96 + reveal * 0.04);
      bell.rotation.y = (1 - reveal) * Math.sin(t * 0.5) * 0.08;
      setSpriteOpacity(brand, smooth(segment(t, 3.85, 4.8)));
      setSpriteOpacity(kicker, smooth(segment(t, 4.25, 5.25)));
      goldLight.intensity = 24 + reveal * 28 + lastBeat * 25;
      rimLight.intensity = 12 * (1 - reveal * 0.75);
      baseRing.rotation.z = t * 0.03;
      particles.rotation.y = t * 0.018;
      (particles.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      const dolly = smoother(segment(t, 0, 6));
      camera.position.set(Math.sin(t * 0.22) * 0.65 * (1 - reveal), 0.8 + dolly * 0.2, 18.8 - dolly * 2.2);
      camera.lookAt(0, -0.2, 0);
      camera.aspect = context.width / context.height;
      camera.updateProjectionMatrix();
    },
    dispose() { disposeTree(scene); },
  };
}
