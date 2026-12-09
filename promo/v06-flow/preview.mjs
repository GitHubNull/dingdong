import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { homedir } from 'node:os';

const project = dirname(fileURLToPath(import.meta.url));
const skill = process.env.MOTION_SHOWREEL_HOME || resolve(homedir(), '.qoder/skills/motion-showreel');
const { createEditorServer } = await import(pathToFileURL(resolve(skill, 'scripts/editor.mjs')));
const servers = [];
try {
  for (const size of ['1920x1080', '1080x1920']) {
    const app = await createEditorServer(project, { size, fps: 30, allowExport: false, readOnly: true });
    app.project.name = '叮咚 · 核心功能动作预演 · 每段 8 秒';
    app.project.shots = [{ id: 'feature-motion-study', t0: 0, t1: 8 }];
    servers.push(app);
    console.log(JSON.stringify({ size, duration: app.project.duration, url: app.url, exportEnabled: false }));
  }
  const review = new URL('/project/review.html', servers[0].url);
  review.searchParams.set('landscape', new URL(servers[0].url).port);
  review.searchParams.set('portrait', new URL(servers[1].url).port);
  console.log(JSON.stringify({ review: review.href }));
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.once(signal, () => Promise.all(servers.map(app => app.close())).then(() => process.exit(0)));
  }
} catch (error) {
  await Promise.all(servers.map(app => app.close()));
  throw error;
}
