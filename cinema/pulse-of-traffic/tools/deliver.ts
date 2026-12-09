import {spawn} from 'node:child_process';
import {access, copyFile, mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {basename, isAbsolute, resolve} from 'node:path';
import {PROJECT_ROOT, outputDir, parseArgs, sha256File, stringArg, writeJsonAtomic} from './chunks';

async function run(command: string, args: string[], cwd?: string): Promise<void> {
  const child = spawn(command, args, {cwd, stdio: ['ignore', 'ignore', 'pipe']});
  let stderr = '';
  child.stderr.on('data', (data: Buffer) => { stderr = `${stderr}${data}`.slice(-20000); });
  return new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? done() : reject(new Error(`${command} 退出码 ${code}\n${stderr}`)));
  });
}

async function transfer(source: string, destination: string): Promise<void> {
  await rm(destination, {force: true});
  await copyFile(source, destination);
}

async function sourceZip(destination: string, root: string): Promise<void> {
  const candidates = ['package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'vite.config.mts', 'index.html', 'render.html', 'README.md', 'src', 'tools', 'assets', 'qa/semantic-checklist.json', 'qa/render-environment.json', 'qa/lookdev-review.json', 'qa/full-audio-remaster.json'];
  const entries: string[] = [];
  for (const entry of candidates) {
    if (await access(resolve(root, entry)).then(() => true, () => false)) entries.push(entry);
  }
  for (const required of ['package.json', 'render.html', 'src', 'tools', 'assets']) {
    if (!entries.includes(required)) throw new Error(`源包缺少 ${required}`);
  }
  const temporary = `${destination}.tmp-${process.pid}.zip`;
  await rm(temporary, {force: true});
  try {
    await run('zip', ['-X', '-q', '-r', temporary, ...entries], root);
    await run('zip', ['-T', temporary]);
    await rename(temporary, destination);
  } catch (error) { await rm(temporary, {force: true}); throw error; }
}

async function main() {
  const args = parseArgs();
  if (args.help) { console.log('用法：pnpm deliver -- --out /绝对路径 [--poster /绝对/poster.png] [--root /绝对/源码目录]'); return; }
  const rootArg = stringArg(args, 'root');
  if (rootArg && !isAbsolute(rootArg)) throw new Error('--root 必须是绝对路径');
  const root = rootArg ?? PROJECT_ROOT;
  const out = await outputDir(args, root);
  const deliver = resolve(out, 'deliver');
  await mkdir(deliver, {recursive: true});
  const qaReportPath = resolve(out, 'qa/report.json');
  const qa = JSON.parse(await readFile(qaReportPath, 'utf8')) as {pass?: boolean};
  if (qa.pass !== true) throw new Error('QA 尚未全部通过，拒绝交付');
  const posterArg = stringArg(args, 'poster');
  if (posterArg && !isAbsolute(posterArg)) throw new Error('--poster 必须是绝对路径');
  const poster = posterArg ?? resolve(out, 'qa/frames/09-brand.png');
  const contact = resolve(out, 'qa/contact-sheet.jpg');
  const master = resolve(out, 'pulse-of-traffic-final.mp4');
  const compat = resolve(out, 'pulse-of-traffic-compat.mp4');
  for (const required of [poster, contact, master, compat]) {
    await access(required).catch(() => { throw new Error(`交付输入不存在: ${required}`); });
  }
  const source = resolve(deliver, 'pulse-of-traffic-source.zip');
  await sourceZip(source, root);
  const files = [
    {source: master, name: 'PULSE_OF_TRAFFIC_2560x1080_60fps.mp4'},
    {source: compat, name: 'PULSE_OF_TRAFFIC_1920x810_60fps_compatibility.mp4'},
    {source: resolve(out, 'audio/score.wav'), name: 'PULSE_OF_TRAFFIC_score_24bit.wav'},
    {source: resolve(out, 'audio/effects.wav'), name: 'PULSE_OF_TRAFFIC_effects_24bit.wav'},
    {source: resolve(out, 'audio/mix-24bit.wav'), name: 'PULSE_OF_TRAFFIC_mix_24bit.wav'},
    {source: resolve(out, 'audio/render-summary.json'), name: 'audio-render-summary.json'},
    {source: resolve(out, 'subtitles/PULSE_OF_TRAFFIC.zh-CN.srt'), name: 'PULSE_OF_TRAFFIC.zh-CN.srt'},
    {source: resolve(out, 'subtitles/PULSE_OF_TRAFFIC.en-US.srt'), name: 'PULSE_OF_TRAFFIC.en-US.srt'},
    {source: resolve(root, 'assets/manifest.json'), name: 'asset-manifest.json'},
    {source: resolve(root, 'qa/semantic-checklist.json'), name: 'semantic-checklist.json'},
    {source: resolve(root, 'qa/render-environment.json'), name: 'render-environment.json'},
    {source: resolve(root, 'qa/lookdev-review.json'), name: 'lookdev-review.json'},
    {source: resolve(root, 'qa/full-audio-remaster.json'), name: 'full-audio-remaster.json'},
    {source: resolve(out, 'qa/audio-audit.json'), name: 'audio-audit.json'},
    {source: resolve(out, 'qa/audio-audit.csv'), name: 'audio-audit.csv'},
    {source: poster, name: 'poster.png'},
    {source: contact, name: 'contact-sheet.jpg'},
    {source: qaReportPath, name: 'qa-report.json'},
    {source: resolve(out, 'qa/assemble.json'), name: 'assemble.json'},
  ];
  for (const file of files) await transfer(file.source, resolve(deliver, file.name));
  files.push({source, name: basename(source)});
  const checksums: Array<{file: string; sha256: string}> = [];
  for (const file of files.sort((a, b) => a.name.localeCompare(b.name))) {
    checksums.push({file: file.name, sha256: await sha256File(resolve(deliver, file.name))});
  }
  const checksumText = checksums.map(item => `${item.sha256}  ${item.file}`).join('\n');
  await writeFile(resolve(deliver, 'SHA256SUMS.txt'), `${checksumText}\n`);
  const manifest = {
    schema: 1, createdAt: new Date().toISOString(), qaPassed: true,
    files: checksums, rebuild: 'pnpm install --frozen-lockfile && pnpm check:facts && pnpm check:assets && pnpm check:qr && pnpm audio:render && pnpm subtitles && pnpm render -- --profile final --workers 2 --resume --out <绝对路径> && pnpm assemble -- --out <相同绝对路径> && pnpm qa -- --out <相同绝对路径> --play chrome',
  };
  await writeJsonAtomic(resolve(deliver, 'delivery.json'), manifest);
  console.log(`交付完成: ${deliver}`);
  for (const item of checksums) console.log(`${item.sha256}  ${item.file}`);
}

main().catch(error => { console.error(error instanceof Error ? error.stack : error); process.exitCode = 1; });
