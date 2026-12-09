import {spawn, type ChildProcess} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {resolve} from 'node:path';
import {chromium, type Browser, type Page} from 'playwright';
import {PROJECT_ROOT, type FilmInfo, type ProfileName, PROFILES} from './chunks';

export interface ViteServer {url: string; port: number; stop: () => Promise<void>}
export interface FilmSession {
  browser: Browser;
  page: Page;
  info: FilmInfo;
  errors: string[];
  close: () => Promise<void>;
}

async function availablePort(): Promise<number> {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('无法分配 Vite 端口');
  const port = address.port;
  await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
  return port;
}

function terminate(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
  try { process.kill(-child.pid, 'SIGTERM'); } catch { child.kill('SIGTERM'); }
}

export async function startVite(root = PROJECT_ROOT, requestedPort?: number): Promise<ViteServer> {
  const port = requestedPort ?? await availablePort();
  const vite = resolve(PROJECT_ROOT, 'node_modules/vite/bin/vite.js');
  const child = spawn(process.execPath, [vite, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: {...process.env, FORCE_COLOR: '0'},
  });
  let output = '';
  const capture = (data: Buffer) => { output = `${output}${data.toString()}`.slice(-12000); };
  child.stdout.on('data', capture); child.stderr.on('data', capture);
  const exited = once(child, 'exit');
  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    terminate(child);
    const timeout = setTimeout(() => {
      if (child.pid && child.exitCode === null) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
      }
    }, 3000);
    await exited; clearTimeout(timeout);
  };
  process.once('exit', () => terminate(child));
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Vite 启动失败（${child.exitCode ?? child.signalCode}）\n${output}`);
    }
    try {
      const response = await fetch(`${url}/render.html`);
      if (response.ok) return {url, port, stop};
    } catch { /* 服务尚未就绪 */ }
    await new Promise(done => setTimeout(done, 150));
  }
  await stop();
  throw new Error(`等待 Vite 就绪超时\n${output}`);
}

export async function openFilm(serverUrl: string, profile: ProfileName): Promise<FilmSession> {
  const expected = PROFILES[profile];
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars',
      '--force-color-profile=srgb', '--font-render-hinting=none',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  try {
    const context = await browser.newContext({
      viewport: {...expected}, deviceScaleFactor: 1, colorScheme: 'dark', reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.stack || error.message));
    const query = new URLSearchParams({
      render: '1', profile, width: String(expected.width), height: String(expected.height), fps: '60',
    });
    await page.goto(`${serverUrl}/render.html?${query}`, {waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => window.filmReady === true, undefined, {timeout: 120000});
    await page.evaluate(() => document.fonts.ready);
    const info = await page.evaluate(() => window.getFilmInfo());
    if (!info || ![info.width, info.height, info.fps, info.totalFrames].every(Number.isFinite)) {
      throw new Error('window.getFilmInfo() 返回值无效');
    }
    if (info.width !== expected.width || info.height !== expected.height || info.fps !== 60) {
      throw new Error(`页面规格 ${info.width}x${info.height}@${info.fps} 与 ${profile} 不符；render.html 需读取 width/height/fps 查询参数`);
    }
    const canvas = await page.evaluate(() => {
      const nodes = document.querySelectorAll('#film');
      const node = nodes.length === 1 ? document.getElementById('film') : null;
      return node instanceof HTMLCanvasElement ? {width: node.width, height: node.height} : null;
    });
    if (!canvas || canvas.width !== info.width || canvas.height !== info.height) {
      throw new Error(`页面必须只有单一 canvas#film，且像素尺寸为 ${info.width}x${info.height}`);
    }
    return {browser, page, info, errors, close: () => browser.close()};
  } catch (error) {
    await browser.close();
    throw error;
  }
}
