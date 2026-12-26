import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import subsetFont from 'subset-font';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..', '..');

export const CHAPTERS = [
  { id: 'c1', file: 'doc/使用/快速开始.md', kicker: '第一部分', short: '快速开始' },
  { id: 'c2', file: 'doc/使用/证书安装.md', kicker: '第二部分', short: '证书安装' },
  { id: 'c3', file: 'doc/使用/抓包与历史.md', kicker: '第三部分', short: '抓包与历史' },
  { id: 'c4', file: 'doc/使用/拦截.md', kicker: '第四部分', short: '拦截' },
  { id: 'c5', file: 'doc/使用/重放.md', kicker: '第五部分', short: '重放' },
  { id: 'c6', file: 'doc/使用/过滤与目标域.md', kicker: '第六部分', short: '过滤与目标域' },
  { id: 'c7', file: 'doc/使用/流量日志.md', kicker: '第七部分', short: '流量日志' },
  { id: 'c8', file: 'doc/使用/攻击.md', kicker: '第八部分', short: '攻击' },
  { id: 'c9', file: 'doc/使用/并发测试.md', kicker: '第九部分', short: '并发测试' },
  { id: 'c10', file: 'doc/使用/Mock.md', kicker: '第十部分', short: 'Mock' },
  { id: 'c11', file: 'doc/使用/会话管理.md', kicker: '第十一部分', short: '会话管理' },
  { id: 'c12', file: 'doc/使用/环境变量.md', kicker: '第十二部分', short: '环境变量' },
  { id: 'c13', file: 'doc/使用/权限测试.md', kicker: '第十三部分', short: '权限测试' },
  { id: 'c14', file: 'doc/使用/插件.md', kicker: '第十四部分', short: '插件' },
  { id: 'c15', file: 'doc/使用/日志.md', kicker: '第十五部分', short: '日志' },
  { id: 'c16', file: 'doc/使用/工程文件.md', kicker: '第十六部分', short: '工程文件' },
  { id: 'c17', file: 'doc/使用/数据与路径.md', kicker: '第十七部分', short: '数据与路径' },
  { id: 'c18', file: 'doc/使用/设置.md', kicker: '第十八部分', short: '设置' },
  { id: 'c19', file: 'doc/使用/CLI.md', kicker: '第十九部分', short: 'CLI 与 MCP 自动化' },
  { id: 'c20', file: 'doc/使用/常见问题.md', kicker: '第二十部分', short: '常见问题' },
  { id: 'c21', file: 'DISCLAIMER.md', kicker: '附录', short: '法律免责声明' },
];

const DOC_TARGETS = new Map([
  ['快速开始.md', 'c1'],
  ['证书安装.md', 'c2'],
  ['抓包与历史.md', 'c3'],
  ['拦截.md', 'c4'],
  ['重放.md', 'c5'],
  ['过滤与目标域.md', 'c6'],
  ['流量日志.md', 'c7'],
  ['攻击.md', 'c8'],
  ['并发测试.md', 'c9'],
  ['Mock.md', 'c10'],
  ['会话管理.md', 'c11'],
  ['环境变量.md', 'c12'],
  ['权限测试.md', 'c13'],
  ['插件.md', 'c14'],
  ['日志.md', 'c15'],
  ['工程文件.md', 'c16'],
  ['数据与路径.md', 'c17'],
  ['设置.md', 'c18'],
  ['CLI.md', 'c19'],
  ['常见问题.md', 'c20'],
  ['DISCLAIMER.md', 'c21'],
]);

function parseArgs(argv) {
  const opts = { version: '', out: path.join(repoRoot, 'tmp', 'guide') };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--version') opts.version = argv[++i] ?? '';
    else if (arg === '--out') opts.out = argv[++i] ?? '';
    else throw new Error(`未知参数: ${arg}`);
  }
  if (!opts.version) {
    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'src/frontend/package.json'), 'utf8'));
    opts.version = pkg.version;
  }
  if (!opts.version) throw new Error('未能确定教程版本号');
  return opts;
}

function githubSlug(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
}

function rewriteLinks(markdown, sourceFile, tag) {
  const sourceDir = path.posix.dirname(sourceFile);
  return markdown.replace(/\[([^\]]+)\]\(([^)\s]+)([^)]*)\)/g, (full, text, target, suffix) => {
    if (/^(https?:|mailto:|#)/.test(target)) return full;
    const [rawFile, anchor] = target.split('#');
    const chapterId = DOC_TARGETS.get(rawFile);
    if (chapterId) {
      const slug = anchor ? `${chapterId}-${anchor.toLowerCase()}` : chapterId;
      const label = text === rawFile ? CHAPTERS.find((c) => c.id === chapterId).short : text;
      return `[${label}](#${slug}${suffix})`;
    }
    const repoPath = path.posix.normalize(path.posix.join(sourceDir, rawFile));
    const url = `https://github.com/GitHubNull/dingdong/blob/${tag}/${repoPath}${anchor ? `#${anchor}` : ''}`;
    return `[${text}](${url}${suffix})`;
  });
}

function scanHeadings(markdown, chapterId) {
  const headings = [];
  const used = new Map();
  let inFence = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!m) continue;
    const depth = m[1].length;
    const base = depth === 1 ? chapterId : `${chapterId}-${githubSlug(m[2])}`;
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count}`;
    headings.push({ depth, text: m[2], id });
  }
  return headings;
}

function renderChapter(chapter, markdown) {
  const headings = scanHeadings(markdown, chapter.id);
  let cursor = 0;
  const md = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const inline = this.parser.parseInline(tokens);
        const heading = headings[cursor++];
        if (!heading) throw new Error(`标题计数不一致: ${chapter.file}`);
        return `<h${depth} id="${heading.id}">${inline}</h${depth}>\n`;
      },
    },
  });
  const body = md
    .parse(markdown)
    .replace(/<table>([\s\S]*?)<\/table>/g, '<div class="table-wrap"><table>$1</table></div>');
  if (cursor !== headings.length) throw new Error(`标题渲染数不一致: ${chapter.file}`);
  return { headings, body };
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeEntities(text) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, entity) => {
    if (entity.startsWith('#x')) return String.fromCodePoint(parseInt(entity.slice(2), 16));
    if (entity.startsWith('#')) return String.fromCodePoint(parseInt(entity.slice(1), 10));
    return named[entity] ?? full;
  });
}

export function extractPlainText(html) {
  const visible = html
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(visible);
}

export function buildGuide(versionInput) {
  const tag = versionInput.startsWith('v') ? versionInput : `v${versionInput}`;
  const version = tag.replace(/^v/, '');
  const css = fs.readFileSync(path.join(scriptDir, 'guide.css'), 'utf8');
  const logoSvg = fs.readFileSync(path.join(repoRoot, 'doc/assets/dingdong-banner-zh.svg'), 'utf8')
    .replace(/<\?xml[^>]*>\s*/g, '')
    .replace(/<!DOCTYPE[^>]*>\s*/g, '')
    .trim();
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const chapters = CHAPTERS.map((chapter) => {
    const raw = fs.readFileSync(path.join(repoRoot, chapter.file), 'utf8');
    const linked = rewriteLinks(raw, chapter.file, tag);
    const { headings, body } = renderChapter(chapter, linked);
    const title = headings.find((h) => h.depth === 1);
    if (!title) throw new Error(`${chapter.file} 缺少一级标题`);
    return { chapter, linked: linked.trim(), headings, body, title };
  });

  const mdToc = chapters
    .map(({ chapter, title, headings }) => {
      const subs = headings
        .filter((h) => h.depth === 2)
        .map((h) => `  - [${h.text}](#${h.id})`);
      return [`- [${title.text}](#${chapter.id})`, ...subs].join('\n');
    })
    .join('\n');

  const combinedMarkdown = [
    `# 叮咚使用指南（${tag}）`,
    '',
    `> 生成日期：${date} · 涵盖快速开始、证书、抓包/拦截/重放、攻击/并发/权限测试、Mock、会话与环境变量、插件、CLI/MCP 自动化、设置与常见问题。`,
    '> 仅限已获授权的安全测试、开发调试与教学研究。',
    '',
    '## 目录',
    '',
    mdToc,
    ...chapters.map(({ chapter, linked }) => [
      '',
      '---',
      '',
      `<!-- ${chapter.kicker} · ${chapter.file} -->`,
      '',
      linked.replace(/^#\s+(.+)$/m, `<a id="${chapter.id}"></a>\n\n# $1`),
    ].join('\n')),
    '',
  ].join('\n').replace(/\n{3,}/g, '\n\n');

  const baseName = `dingdong-guide-${version}`;
  const chaptersHtml = chapters
    .map(({ chapter, body }) => `
<section class="chapter">
  <div class="chapter-kicker">${escapeHtml(chapter.kicker)}</div>
  ${body}
</section>`)
    .join('\n');

  const tocHtml = chapters
    .map(({ chapter, title, headings }) => {
      const subs = headings
        .filter((h) => h.depth === 2)
        .map((h) => `<li class="toc-h2"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`)
        .join('');
      return `<li><a href="#${chapter.id}">${escapeHtml(title.text)}</a><ul>${subs}</ul></li>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>叮咚使用指南（${escapeHtml(tag)}）</title>
  <style>
/*__EMBEDDED_FONTS__*/
${css}
  </style>
</head>
<body>
  <header class="cover">
    <div class="logo">${logoSvg}</div>
    <span class="badge">DINGDONG · 使用指南</span>
    <h1>叮咚使用指南</h1>
    <p class="subtitle">跨平台 HTTP(S) 代理流量捕获、拦截与重放的安全测试桌面工具：覆盖代理与重放核心工作流，轻量开箱即用</p>
    <div class="meta">
      版本：<strong>${escapeHtml(tag)}</strong><br>
      生成日期：${date}<br>
      内容来源：<code>doc/使用/</code> 与 <code>DISCLAIMER.md</code>
    </div>
    <p class="notice"><strong>合规提示：</strong>本工具仅限用于已获授权的安全测试、开发调试与教学研究。下载、构建或使用本项目即表示同意附录《法律免责声明》。</p>
  </header>

  <nav class="toc">
    <p class="toc-title">目录</p>
    <ul>
      ${tocHtml}
    </ul>
  </nav>

  <main>
    ${chaptersHtml}
  </main>
</body>
</html>
`;

  return { version, tag, date, baseName, combinedMarkdown, html, plainText: extractPlainText(html) };
}

async function embedFonts(html, plainText) {
  const fontsDir = path.join(scriptDir, 'fonts');
  const { chars } = JSON.parse(fs.readFileSync(path.join(fontsDir, 'charset.json'), 'utf8'));
  const covered = new Set(chars);
  const subsetText = `${plainText}${Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')}`;
  const missing = [...new Set(subsetText)].filter((ch) => !covered.has(ch));
  if (missing.length > 0) {
    throw new Error(
      `教程包含字体子集未覆盖的字符（${missing.length} 个）: ${missing.slice(0, 20).join(' ')}\n`
      + '请先运行 node scripts/docs/update-font.mjs 重新生成内嵌字体子集',
    );
  }

  const faces = [];
  for (const [weight, file] of [[400, 'NotoSansSC-Regular.woff2'], [700, 'NotoSansSC-Bold.woff2']]) {
    const woff2 = await subsetFont(fs.readFileSync(path.join(fontsDir, file)), subsetText, { targetFormat: 'woff2' });
    faces.push(
      `@font-face {\n`
      + `  font-family: "Guide Sans";\n`
      + `  font-style: normal;\n`
      + `  font-weight: ${weight};\n`
      + `  font-display: block;\n`
      + `  src: url(data:font/woff2;base64,${Buffer.from(woff2).toString('base64')}) format("woff2");\n`
      + `}`,
    );
  }
  return html.replace('/*__EMBEDDED_FONTS__*/', faces.join('\n'));
}

async function main() {
  const opts = parseArgs(process.argv);
  const guide = buildGuide(opts.version);
  const html = await embedFonts(guide.html, guide.plainText);

  const externalRefs = html.match(/<(?:img|script|link|iframe|source|video|audio)\b[^>]*\b(?:src|href|srcset)\s*=\s*["']https?:\/\/[^"']*["']|url\(\s*["']?https?:\/\/|@import\s+["']https?:\/\//gi) ?? [];
  if (externalRefs.length > 0) {
    throw new Error(`HTML 含外部资源加载，违反离线自包含约束: ${externalRefs.join(', ')}`);
  }

  fs.mkdirSync(opts.out, { recursive: true });
  fs.writeFileSync(path.join(opts.out, `${guide.baseName}.md`), guide.combinedMarkdown);
  fs.writeFileSync(path.join(opts.out, `${guide.baseName}.html`), html);
  fs.writeFileSync(
    path.join(opts.out, 'manifest.json'),
    `${JSON.stringify({ version: guide.version, tag: guide.tag, date: guide.date, md: `${guide.baseName}.md`, html: `${guide.baseName}.html`, pdf: `${guide.baseName}.pdf` }, null, 2)}\n`,
  );
  console.log(`使用教程已生成: ${guide.baseName}.{md,html}（HTML ${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB）→ ${opts.out}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message ?? err);
    process.exit(1);
  });
}
