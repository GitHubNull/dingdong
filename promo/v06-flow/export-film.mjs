import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { join, normalize, extname, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const skill = process.env.MOTION_SHOWREEL_HOME || '/home/wgh/.qoder/skills/motion-showreel';
const require = createRequire(join(skill, 'scripts/package.json'));
const { chromium } = require('playwright');

const root = resolve('.');
const FPS = 30, FRAMES = 2700;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };
const server = createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    let file = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch { res.writeHead(500).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
console.log('static server on', port);

mkdirSync('out', { recursive: true });
const targets = [
  { w: 1920, h: 1080, out: 'out/dingdong-qingqing-90s-landscape.mp4' },
  { w: 1080, h: 1920, out: 'out/dingdong-qingqing-90s-portrait.mp4' },
];

const browser = await chromium.launch({ headless: true });
try {
  for (const target of targets) {
    const page = await browser.newPage({ viewport: { width: target.w, height: target.h }, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${port}/index.html?sequence=film&w=${target.w}&h=${target.h}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.READY === true, null, { timeout: 120000 });
    const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-v', 'error',
      '-f', 'image2pipe', '-vcodec', 'png', '-framerate', String(FPS), '-i', 'pipe:0',
      '-i', 'audio/mix-preview.wav',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
      '-movflags', '+faststart',
      '-af', 'volume=-1.5dB', '-c:a', 'aac', '-b:a', '320k',
      '-shortest', target.out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const started = Date.now();
    for (let f = 0; f < FRAMES; f++) {
      const t = f / FPS;
      const dataUrl = await page.evaluate(tt => {
        window.render(tt, { frameTime: tt, fps: 30 });
        return document.querySelector('canvas').toDataURL('image/png');
      }, t);
      const buf = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
      if (f % 300 === 0 || f === FRAMES - 1) console.log(JSON.stringify({ file: target.out, frame: f, elapsedSec: Math.round((Date.now() - started) / 1000) }));
    }
    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code !== 0) throw new Error(`ffmpeg failed for ${target.out}: ${code}`);
    console.log('encoded', target.out);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log('EXPORT_DONE');
