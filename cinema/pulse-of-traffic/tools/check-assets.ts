import {lstat, readFile, readdir, stat} from 'node:fs/promises';
import {dirname, extname, isAbsolute, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PROJECT_ROOT, sha256File} from './chunks';

interface AssetEntry {path?: string; kind?: string; source?: string; license?: string; sha256?: string}

async function walk(directory: string, root: string, errors: string[]): Promise<string[]> {
  const result: string[] = [];
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = resolve(directory, entry.name);
    if (entry.isSymbolicLink()) { errors.push(`不允许符号链接: ${relative(root, path)}`); continue; }
    if (entry.isDirectory()) result.push(...await walk(path, root, errors));
    else if (entry.isFile()) result.push(path);
  }
  return result;
}

function inside(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function references(text: string): string[] {
  const found: string[] = [];
  const patterns = [
    /(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g,
    /(?:src|href)\s*=\s*['"]([^'"]+)['"]/g,
    /url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/g,
  ];
  for (const pattern of patterns) for (const match of text.matchAll(pattern)) found.push(match[1]);
  return found;
}

async function checkSources(errors: string[]): Promise<number> {
  const roots = [resolve(PROJECT_ROOT, 'src'), resolve(PROJECT_ROOT, 'tools')];
  for (const html of ['index.html', 'render.html']) {
    await stat(resolve(PROJECT_ROOT, html)).then(() => roots.push(resolve(PROJECT_ROOT, html))).catch(() => undefined);
  }
  const files: string[] = [];
  for (const path of roots) {
    const info = await lstat(path);
    if (info.isSymbolicLink()) errors.push(`不允许符号链接: ${relative(PROJECT_ROOT, path)}`);
    else if (info.isDirectory()) files.push(...await walk(path, PROJECT_ROOT, errors));
    else files.push(path);
  }
  const scanned = files.filter(file => file !== fileURLToPath(import.meta.url) && ['.ts', '.tsx', '.js', '.jsx', '.css', '.html', '.json'].includes(extname(file)));
  for (const file of scanned) {
    const text = await readFile(file, 'utf8');
    const label = relative(PROJECT_ROOT, file);
    for (const forbidden of ['/home/', 'file://', '.scratch/', '../promo', 'promo/']) {
      if (text.includes(forbidden)) errors.push(`${label} 含外部/旧宣传工程引用「${forbidden}」`);
    }
    for (const ref of references(text)) {
      if (/^https?:\/\//i.test(ref) || ref.startsWith('//')) { errors.push(`${label} 使用远程运行时资源: ${ref}`); continue; }
      if (ref.startsWith('data:') || ref.startsWith('#')) continue;
      if (ref.startsWith('.')) {
        const target = resolve(dirname(file), ref);
        if (!inside(PROJECT_ROOT, target)) errors.push(`${label} 引用越出工程: ${ref}`);
      } else if (ref.startsWith('/') && !inside(PROJECT_ROOT, resolve(PROJECT_ROOT, ref.slice(1)))) {
        errors.push(`${label} 的绝对资源路径无效: ${ref}`);
      }
    }
  }
  return scanned.length;
}

async function checkManifest(errors: string[]): Promise<number> {
  const path = resolve(PROJECT_ROOT, 'assets/manifest.json');
  const manifest = JSON.parse(await readFile(path, 'utf8')) as {assets?: AssetEntry[]};
  if (!Array.isArray(manifest.assets) || !manifest.assets.length) { errors.push('assets/manifest.json 缺少 assets'); return 0; }
  const declared = new Set<string>();
  for (const [index, item] of manifest.assets.entries()) {
    if (!item.path || !item.kind || !item.source || !item.license) { errors.push(`资源条目 ${index} 缺少 path/kind/source/license`); continue; }
    const target = resolve(PROJECT_ROOT, item.path);
    if (!inside(PROJECT_ROOT, target)) { errors.push(`资源路径越界: ${item.path}`); continue; }
    declared.add(item.path.split('/').join('/'));
    const info = await stat(target).catch(() => undefined);
    if (!info) { errors.push(`资源不存在: ${item.path}`); continue; }
    if (info.isFile()) {
      if (!/^[a-f0-9]{64}$/.test(item.sha256 ?? '')) errors.push(`资源缺少 SHA-256: ${item.path}`);
      else if (await sha256File(target) !== item.sha256) errors.push(`资源哈希不匹配: ${item.path}`);
    }
  }
  const assetFiles = await walk(resolve(PROJECT_ROOT, 'assets'), PROJECT_ROOT, errors);
  for (const file of assetFiles) {
    const rel = relative(PROJECT_ROOT, file).split('/').join('/');
    if (rel === 'assets/manifest.json' || rel.startsWith('assets/licenses/')) continue;
    if (!declared.has(rel)) errors.push(`资源未登记: ${rel}`);
  }
  const licenses = await readdir(resolve(PROJECT_ROOT, 'assets/licenses')).catch(() => []);
  if (!licenses.length) errors.push('缺少 assets/licenses 授权文本');
  return manifest.assets.length;
}

async function checkPackage(errors: string[]): Promise<void> {
  const pkg = JSON.parse(await readFile(resolve(PROJECT_ROOT, 'package.json'), 'utf8')) as {dependencies?: Record<string, string>; devDependencies?: Record<string, string>};
  for (const [name, version] of Object.entries({...pkg.dependencies, ...pkg.devDependencies})) {
    if (/^(?:file|link):/.test(version)) {
      const target = resolve(PROJECT_ROOT, version.replace(/^(?:file|link):/, ''));
      if (!inside(PROJECT_ROOT, target)) errors.push(`依赖 ${name} 链接到工程外: ${version}`);
    }
  }
}

async function main() {
  const errors: string[] = [];
  const sourceFiles = await checkSources(errors);
  const assets = await checkManifest(errors);
  await checkPackage(errors);
  if (errors.length) {
    for (const error of errors) console.error(`FAIL ${error}`);
    throw new Error(`资源独立性检查共 ${errors.length} 项失败`);
  }
  console.log(`PASS ${sourceFiles} 个源码/页面文件无越界或远程运行时引用，${assets} 条资源登记、哈希与授权完整`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
