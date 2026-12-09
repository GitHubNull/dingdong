import * as THREE from 'three';
import type {FilmWorld} from '../film/types';
import {segment, smooth, smoother} from '../film/easing';
import {addStudioLights, createParticleField, disposeTree, glowMaterial, INK, makeLabel, obsidianMaterial} from '../three/materials';

interface Evidence {
  group: THREE.Group;
  from: THREE.Vector3;
  target: THREE.Vector3;
  materials: THREE.MeshStandardMaterial[];
  phase: number;
}

const spriteOpacity = (sprite: THREE.Sprite, value: number) => {
  (sprite.material as THREE.SpriteMaterial).opacity = value;
};

function evidenceCard(color: string, label: string | null, from: THREE.Vector3, phase: number): Evidence {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: '#111923', emissive: color, emissiveIntensity: 0.16,
    metalness: 0.65, roughness: 0.3, transparent: true,
  });
  const card = new THREE.Mesh(new THREE.BoxGeometry(label ? 3.5 : 3.1, label ? 0.72 : 0.28, 0.14), material);
  group.add(card);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.09, label ? 0.58 : 0.2, 0.19), glowMaterial(color, 0.85));
  stripe.position.x = label ? -1.58 : -1.38;
  group.add(stripe);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), glowMaterial(color));
  dot.position.set(label ? 1.45 : 1.25, 0, 0.12);
  group.add(dot);
  if (!label) {
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.35 + i * 0.22, 0.025, 0.03), glowMaterial('#e8c477', 0.45));
      bar.position.set(-0.75 + i * 0.48, 0, 0.1);
      group.add(bar);
    }
  }
  if (label) {
    const text = makeLabel(label, color, 48, 512);
    text.scale.set(2.7, 0.84, 1);
    text.position.z = 0.14;
    group.add(text);
  }
  group.position.copy(from);
  return {group, from: from.clone(), target: new THREE.Vector3(0, 2.4, 0), materials: [material], phase};
}

function reportSheet(title: string, subtitle: string, color: string) {
  const group = new THREE.Group();
  const page = new THREE.MeshStandardMaterial({
    color: '#e9e3d7', emissive: '#7d6745', emissiveIntensity: 0.12,
    metalness: 0.08, roughness: 0.72, transparent: true,
  });
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(2.55, 3.35, 0.09), page);
  group.add(sheet);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(sheet.geometry), new THREE.LineBasicMaterial({color, transparent: true, opacity: 0.8}));
  group.add(edge);
  const heading = makeLabel(title, '#18232b', 70, 512);
  heading.position.set(0, 0.95, 0.11);
  heading.scale.set(2.3, 0.72, 1);
  group.add(heading);
  const sub = makeLabel(subtitle, '#5f513e', 31, 512);
  sub.position.set(0, 0.42, 0.11);
  sub.scale.set(2.25, 0.7, 1);
  group.add(sub);
  for (let i = 0; i < 6; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(i % 3 === 2 ? 1.2 : 1.75, 0.025, 0.015), glowMaterial(color, 0.38));
    line.position.set(-0.12, -0.05 - i * 0.25, 0.07);
    group.add(line);
  }
  group.userData.page = page;
  return group;
}

function makeWorkstation() {
  const station = new THREE.Group();
  const desk = new THREE.Mesh(new THREE.BoxGeometry(12, 0.38, 5.2), obsidianMaterial('#1b1208'));
  desk.position.y = 0;
  station.add(desk);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(12.15, 0.055, 5.32), glowMaterial('#d6a958', 0.36));
  trim.position.y = 0.2;
  station.add(trim);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(8, 4.8, 0.38), obsidianMaterial());
  frame.position.set(0, 3.35, 0);
  station.add(frame);
  const screenMaterial = new THREE.MeshStandardMaterial({color: '#e9e3d7', emissive: '#e9e3d7', emissiveIntensity: 0.42, roughness: 0.5});
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(7.35, 4.12), screenMaterial);
  screen.position.set(0, 3.35, 0.205);
  station.add(screen);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 1.35, 12), obsidianMaterial());
  stand.position.set(0, 0.88, 0);
  station.add(stand);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.16, 32), obsidianMaterial());
  foot.position.set(0, 0.3, 0);
  station.add(foot);
  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.18, 1.75), obsidianMaterial());
  keyboard.position.set(-0.5, 0.36, 1.45);
  keyboard.rotation.x = -0.08;
  station.add(keyboard);
  const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.08, 0.23), new THREE.MeshStandardMaterial({color: '#39414a', metalness: 0.45, roughness: 0.5}), 70);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 70; i++) {
    const row = Math.floor(i / 14);
    const col = i % 14;
    matrix.makeTranslation(-2.55 + col * 0.37, 0.49, 0.92 + row * 0.28);
    keys.setMatrixAt(i, matrix);
  }
  station.add(keys);
  const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 12), obsidianMaterial());
  mouse.scale.set(0.72, 0.35, 1.05);
  mouse.position.set(3.15, 0.43, 1.5);
  station.add(mouse);
  return {station, screenMaterial};
}

export function createReportsWorld(): FilmWorld {
  const scene = new THREE.Scene();
  scene.background = INK.clone();
  scene.fog = new THREE.FogExp2('#05070c', 0.025);
  const camera = new THREE.PerspectiveCamera(39, 16 / 9, 0.1, 140);
  addStudioLights(scene, 1.25);
  const reportLight = new THREE.PointLight('#9fd8ff', 24, 28, 2);
  reportLight.position.set(0, 5, 4);
  scene.add(reportLight);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(13, 13.8, 0.3, 80), obsidianMaterial());
  floor.position.y = -0.55;
  scene.add(floor);

  const states = [
    {text: '疑似越权  REVIEW', color: '#ff6e6e'},
    {text: '安全  SAFE', color: '#6fe0a0'},
    {text: '待确认  REVIEW', color: '#f4c968'},
    {text: '错误  ERROR', color: '#9ca8b5'},
  ];
  const evidence: Evidence[] = [];
  states.forEach((state, i) => {
    const item = evidenceCard(state.color, state.text, new THREE.Vector3(-5.1, 1.3 + i * 1.18, 0), i);
    item.group.rotation.y = 0.28;
    evidence.push(item);
    scene.add(item.group);
  });
  for (let i = 0; i < 14; i++) {
    const color = i % 5 === 0 ? '#ff7b70' : i % 3 === 0 ? '#6fe0a0' : '#efbd68';
    const item = evidenceCard(color, null, new THREE.Vector3(4.8, 0.65 + i * 0.38, -0.3 + (i % 2) * 0.35), i + 4);
    item.group.rotation.y = -0.32;
    evidence.push(item);
    scene.add(item.group);
  }
  const authzTitle = makeLabel('AUTHZ  /  FOUR STATES', '#d5e7f4', 38);
  authzTitle.position.set(-5, 6.15, 0);
  const hammerTitle = makeLabel('HAMMER  /  RESULT STREAM', '#efc980', 38);
  hammerTitle.position.set(4.8, 6.15, 0);
  scene.add(authzTitle, hammerTitle);

  const reports = new THREE.Group();
  const html = reportSheet('HTML', 'SELF-CONTAINED REPORT', '#4f9fc8');
  const markdown = reportSheet('MD', 'MARKDOWN EVIDENCE', '#bd8d42');
  html.position.x = -1.35;
  markdown.position.x = 1.35;
  reports.add(html, markdown);
  reports.position.set(0, 2.5, 0);
  scene.add(reports);
  const delivery = makeLabel('EVIDENCE  →  DELIVERY', '#b8e1ff', 38);
  delivery.position.set(0, 5.3, 0);
  scene.add(delivery);

  const {station, screenMaterial} = makeWorkstation();
  station.position.y = -0.25;
  scene.add(station);
  const screenLightText = makeLabel('HTML  /  MARKDOWN', '#17232c', 55);
  screenLightText.position.set(0, 4.25, 0.28);
  screenLightText.scale.set(5.8, 1.2, 1);
  station.add(screenLightText);
  const screenDarkText = makeLabel('HTML  /  MARKDOWN', '#f5d99b', 55);
  screenDarkText.position.copy(screenLightText.position);
  screenDarkText.scale.copy(screenLightText.scale);
  station.add(screenDarkText);
  const language = makeLabel('中文  /  English', '#f1d69c', 46);
  language.position.set(-3.5, 1.05, 2.15);
  language.scale.set(3.7, 0.95, 1);
  station.add(language);
  const theme = makeLabel('亮色  /  暗色', '#f1d69c', 46);
  theme.position.set(0, 1.05, 2.15);
  theme.scale.set(3.2, 0.95, 1);
  station.add(theme);
  const stack = makeLabel('Rust  +  Vue 3  +  系统 WebView', '#8de1dc', 39);
  stack.position.set(0, -0.48, 2.65);
  stack.scale.set(7.5, 1.2, 1);
  station.add(stack);
  const particles = createParticleField(460, 27, 106, '#a9d9ef');
  particles.position.y = 4;
  scene.add(particles);
  const paper = new THREE.Color('#e9e3d7');
  const night = new THREE.Color('#07131d');

  return {
    scene,
    camera,
    update(context) {
      const t = context.localTime;
      const fold = smoother(segment(t, 1.65, 3.75));
      evidence.forEach((item, i) => {
        item.group.position.lerpVectors(item.from, item.target, fold);
        item.group.position.y += Math.sin(fold * Math.PI) * (0.5 + (i % 4) * 0.15);
        if (fold < 0.02) item.group.position.y += Math.sin(t * 1.8 + item.phase) * 0.07;
        item.group.rotation.y = (i < 4 ? 0.28 : -0.32) * (1 - fold) + fold * Math.PI * (i % 2 ? 1 : -1);
        item.group.scale.setScalar(1 - fold * 0.88);
        item.materials.forEach(material => { material.opacity = 1 - smooth(segment(t, 3.15, 4)); });
      });
      spriteOpacity(authzTitle, 1 - smooth(segment(t, 1.8, 3)));
      spriteOpacity(hammerTitle, 1 - smooth(segment(t, 1.8, 3)));
      const arrive = smoother(segment(t, 3.05, 4.35));
      const dock = smoother(segment(t, 5.75, 7.1));
      reports.visible = arrive > 0 && dock < 0.995;
      reports.scale.setScalar(Math.max(0.001, arrive * (1 - dock * 0.55)));
      reports.position.set(0, 2.5 + dock * 0.85, dock * 0.4);
      reports.rotation.y = (1 - arrive) * -0.8 + Math.sin(t * 0.7) * 0.05 * (1 - dock);
      html.position.x = -1.35 * (1 - dock);
      markdown.position.x = 1.35 * (1 - dock);
      spriteOpacity(delivery, smooth(segment(t, 3.4, 4.1)) * (1 - smooth(segment(t, 5.5, 6.4))));
      const build = smoother(segment(t, 5.25, 7.35));
      station.visible = build > 0;
      station.scale.setScalar(Math.max(0.001, build));
      station.position.y = -0.25 - (1 - build) * 2;
      const dark = smoother(segment(t, 7.55, 8.8));
      screenMaterial.color.copy(paper).lerp(night, dark);
      screenMaterial.emissive.copy(paper).lerp(night, dark);
      screenMaterial.emissiveIntensity = 0.42 + dark * 0.18;
      spriteOpacity(screenLightText, 1 - dark);
      spriteOpacity(screenDarkText, dark);
      reportLight.intensity = 18 + arrive * 20;
      reportLight.color.set(dark > 0.5 ? '#efbd68' : '#9fd8ff');
      particles.rotation.y = t * 0.015;
      (particles.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      const wide = smoother(segment(t, 0, 5.2));
      const finish = smoother(segment(t, 7, 10));
      camera.position.set(Math.sin(t * 0.2) * 0.8, 7.8 - wide * 1.2 + finish * 0.3, 17.5 - wide * 3 - finish * .8);
      camera.lookAt(0, 2.35, 0);
      camera.aspect = context.width / context.height;
      camera.updateProjectionMatrix();
    },
    dispose() { disposeTree(scene); },
  };
}
