import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, normalize, extname, resolve } from 'node:path';

const skill = process.env.MOTION_SHOWREEL_HOME || '/home/wgh/.qoder/skills/motion-showreel';
const require = createRequire(join(skill, 'scripts/package.json'));
const { chromium } = require('playwright');

const root = resolve('.');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.json': 'application/json' };
const server = createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const file = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch { res.writeHead(500).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

mkdirSync('out/stills', { recursive: true });
const shots = [
  { name: 'cover', t: 85 },
  { name: 'capture', t: 2 },
  { name: 'session', t: 17.5 },
  { name: 'authz-batch', t: 29 },
  { name: 'authz-matrix', t: 40 },
  { name: 'authz-report', t: 55.5 },
  { name: 'concurrency', t: 63 },
  { name: 'concurrency-report', t: 71.5 },
];
const browser = await chromium.launch({ headless: true });
try {
  for (const size of [{ w: 1920, h: 1080, key: 'L' }, { w: 1080, h: 1920, key: 'P' }]) {
    const page = await browser.newPage({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${port}/index.html?sequence=film&w=${size.w}&h=${size.h}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.READY === true, null, { timeout: 120000 });
    for (const shot of shots) {
      const dataUrl = await page.evaluate(tt => {
        window.render(tt, { frameTime: tt, fps: 30 });
        return document.querySelector('canvas').toDataURL('image/png');
      }, shot.t);
      const file = `out/stills/${size.key}-${shot.name}.png`;
      writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
      console.log(file);
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log('STILLS_DONE');
