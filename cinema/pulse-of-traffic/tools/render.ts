import {access, mkdir} from 'node:fs/promises';
import {isAbsolute, resolve} from 'node:path';
import {openFilm, startVite} from './browser';
import {
  CHUNK_FRAMES, PROJECT_ROOT, PROFILES, chunkJobs, outputDir, parseArgs,
  profileArg, resumeReason, sourceHashes, stringArg, numberArg,
  type ChunkJob, type RenderConfig,
} from './chunks';
import {renderChunk} from './worker';

const USAGE = `用法：
  pnpm render -- --profile preview|final --workers 2 --resume --start 0 --end 120 --out /绝对路径

选项：
  --profile   preview=1280x540，final=2560x1080（默认 final）
  --workers   并行 Chrome 数，默认 2
  --resume    校验源码/资产哈希与配置后跳过已完成分块
  --start/end 帧范围，end 为开区间，按 120 帧对齐
  --port      指定独立 Vite 端口；默认自动分配
  --root      页面工程根目录（联调用，默认当前工程）
  --out       绝对输出目录，默认 <工程>/out`;

async function main() {
  const args = parseArgs();
  if (args.help) { console.log(USAGE); return; }
  const rootArg = stringArg(args, 'root');
  if (rootArg && !isAbsolute(rootArg)) throw new Error('--root 必须是绝对路径');
  const root = rootArg ? resolve(rootArg) : PROJECT_ROOT;
  await access(resolve(root, 'render.html')).catch(() => { throw new Error(`缺少 ${resolve(root, 'render.html')}（主线页面）`); });
  const profile = profileArg(args);
  const workers = numberArg(args, 'workers', 2);
  if (workers < 1 || workers > 16) throw new Error('--workers 范围为 1–16');
  const port = numberArg(args, 'port', 0) || undefined;
  if (port !== undefined && (port < 1 || port > 65535)) throw new Error('--port 范围为 1–65535');
  const out = await outputDir(args, root);
  const chunksDir = resolve(out, 'chunks', profile);
  await mkdir(chunksDir, {recursive: true});
  const server = await startVite(root, port);
  console.log(`Vite: ${server.url}/render.html`);
  let first;
  try {
    first = await openFilm(server.url, profile);
    const info = first.info;
    if (info.totalFrames !== 6120 || !Number.isInteger(info.totalFrames)) {
      throw new Error(`getFilmInfo().totalFrames 必须为 6120，实际 ${info.totalFrames}`);
    }
    const config: RenderConfig = {profile, ...PROFILES[profile], fps: info.fps, totalFrames: info.totalFrames, chunkFrames: CHUNK_FRAMES};
    const start = numberArg(args, 'start', 0);
    const end = numberArg(args, 'end', info.totalFrames);
    const jobs = chunkJobs(config, start, end);
    const hashes = await sourceHashes(root);
    const pending: ChunkJob[] = [];
    for (const job of jobs) {
      const reason = args.resume ? await resumeReason(chunksDir, job, config, hashes) : undefined;
      if (args.resume && !reason) console.log(`跳过 ${String(job.index).padStart(4, '0')}（已完成）`);
      else { if (reason) console.log(`重渲 ${String(job.index).padStart(4, '0')}：${reason}`); pending.push(job); }
    }
    await first.close(); first = undefined;
    if (!pending.length) { console.log('所选分块均已有效，无需渲染。'); return; }
    const started = Date.now();
    let completed = 0;
    await Promise.all(Array.from({length: Math.min(workers, pending.length)}, async (_, workerId) => {
      const session = await openFilm(server.url, profile);
      try {
        for (let cursor = workerId; cursor < pending.length; cursor += Math.min(workers, pending.length)) {
          const job = pending[cursor];
          const manifest = await renderChunk({
            session, chunksDir, job, config, hashes,
            onProgress: frame => {
              if ((frame - job.start + 1) % 60 === 0 || frame + 1 === job.end) {
                console.log(`worker ${workerId + 1}: chunk ${job.index} ${frame - job.start + 1}/${job.end - job.start}`);
              }
            },
          });
          completed++;
          console.log(`完成 ${manifest.video.file}（${completed}/${pending.length}）`);
        }
      } finally { await session.close(); }
    }));
    console.log(`渲染完成：${completed} 块，${((Date.now() - started) / 1000).toFixed(1)}s，${chunksDir}`);
  } finally {
    if (first) await first.close();
    await server.stop();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});
