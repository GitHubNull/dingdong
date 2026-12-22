#!/usr/bin/env node
/**
 * DdIcon 消费方契约校验 + 预览页生成（零依赖）。
 *
 * 图标源文件已迁移至独立包 dingdong-icons（SVG 规范校验在 dingdong-icons 仓库执行）。
 * 本脚本在主仓负责三项消费方契约：
 *  1. 已安装 dingdong-icons 的线性/实心 SVG 与十组名称清单一一对应、无内联颜色；
 *  2. 后端 plugin/manifest.rs::UI_ICONS、前端 pluginIcons.ts 与 DD_ICON_NAMES_PLUGIN 三方一致；
 *  3. 前端业务源码中的完整 dd-* 字符串字面量均已注册（防止改名/拼写错误产生空白图标）；
 *  4. 生成 src/frontend/icon-preview.html 评审页（深/浅底、线性/实心并排）。
 *
 * 用法：node scripts/check-icons.mjs   （由 src/frontend `pnpm run icons:check` 调用）
 */
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { dirname, join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkgRoot = join(repoRoot, 'src/frontend/node_modules/dingdong-icons')
const iconsDir = join(pkgRoot, 'assets/icons')
const solidDir = join(iconsDir, 'solid')
const pkgSrcDir = join(pkgRoot, 'src')
const frontendSrc = join(repoRoot, 'src/frontend/src')
const previewPath = join(repoRoot, 'src/frontend/icon-preview.html')

const NAME_LIST_FILES = [
  'ddIconNamesNav.ts',
  'ddIconNamesPlugin.ts',
  'ddIconNamesDomain.ts',
  'ddIconNamesState.ts',
  'ddIconNamesUi.ts',
  'ddIconNamesSecurity.ts',
  'ddIconNamesNetwork.ts',
  'ddIconNamesCodec.ts',
  'ddIconNamesWidget.ts',
  'ddIconNamesPlatform.ts'
]

// 非图标用途的完整 dd-* 字面量（CSS 类名与本地存储键）
const NON_ICON_LITERALS = new Set(['dd-icon', 'dd-icon--solid', 'dd-accent', 'dd-filter-panel-prefs'])
const errors = []
const fail = (msg) => errors.push(msg)

if (!existsSync(pkgSrcDir)) {
  console.error(`✗ 未找到 dingdong-icons，请先在 src/frontend 执行 pnpm install`)
  process.exit(1)
}

// ---- 1. 读取 dingdong-icons 清单与 SVG ----
const listed = new Map()
const groups = []
for (const listFile of NAME_LIST_FILES) {
  const text = readFileSync(join(pkgSrcDir, listFile), 'utf8')
  const names = []
  for (const m of text.matchAll(/'(dd-[a-z0-9-]+)'/g)) {
    if (listed.has(m[1])) fail(`${m[1]} 在 dingdong-icons 多个清单中重复`)
    listed.set(m[1], listFile)
    names.push(m[1])
  }
  groups.push({ title: listFile.replace(/^ddIconNames/, '').replace(/\.ts$/, ''), names })
}

function readSvgs(dir, tag) {
  const map = new Map()
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.svg')).sort() : []
  for (const file of files) {
    const name = file.replace(/\.svg$/, '')
    const content = readFileSync(join(dir, file), 'utf8').trim()
    if (!/^dd-[a-z0-9]+(-[a-z0-9]+)*\.svg$/.test(file)) fail(`${tag}${file}: 文件名不符合规范`)
    if (!/^<svg[\s>][\s\S]*<\/svg>$/.test(content)) fail(`${tag}${file}: 必须是单一 <svg> 根元素`)
    const stripped = content
      .replace(/class="[^"]*"/g, '')
      .replace(/currentColor/g, '')
      .replace(/fill="none"/g, '')
    if (/#[0-9a-fA-F]{3,8}\b/.test(stripped) || /rgb(a)?\(/.test(stripped)) {
      fail(`${tag}${file}: 存在内联颜色`)
    }
    if (!listed.has(name)) fail(`${tag}${file}: 未登记进 dingdong-icons 清单`)
    map.set(name, content)
  }
  return map
}

const svgs = readSvgs(iconsDir, '')
const solidSvgs = readSvgs(solidDir, 'solid/')
for (const name of listed.keys()) {
  if (!svgs.has(name)) fail(`清单列出 ${name}，但 dingdong-icons 缺少线性 SVG`)
  if (!solidSvgs.has(name)) fail(`清单列出 ${name}，但 dingdong-icons 缺少实心 SVG`)
}

// ---- 2. 后端 UI_ICONS ↔ 前端 pluginIcons.ts ↔ DD_ICON_NAMES_PLUGIN ----
const manifestText = readFileSync(join(repoRoot, 'src/backend/src/plugin/manifest.rs'), 'utf8')
const uiIconsMatch = manifestText.match(/pub const UI_ICONS:\s*\[&str;\s*\d+\]\s*=\s*\[([\s\S]*?)\];/)
const backendIcons = uiIconsMatch ? [...uiIconsMatch[1].matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]) : []
if (!backendIcons.length) fail('未能从 plugin/manifest.rs 解析 UI_ICONS')

const pluginTsText = readFileSync(join(frontendSrc, 'utils/pluginIcons.ts'), 'utf8')
const mapMatch = pluginTsText.match(/const PLUGIN_ICON_NAMES[^=]*=\s*\{([\s\S]*?)\}/)
const frontendPluginKeys = mapMatch ? [...mapMatch[1].matchAll(/^\s*([a-z0-9-]+):\s*'(dd-[a-z0-9-]+)'/gm)] : []
const pkgPluginNames = groups.find((g) => g.title === 'Plugin').names.map((n) => n.replace(/^dd-/, ''))

for (const key of backendIcons) {
  if (!frontendPluginKeys.some((m) => m[1] === key && m[2] === `dd-${key}`)) {
    fail(`后端 UI_ICONS 键 ${key} 在前端 pluginIcons.ts 中缺失或映射不一致`)
  }
  if (!pkgPluginNames.includes(key)) fail(`后端 UI_ICONS 键 ${key} 未包含在 DD_ICON_NAMES_PLUGIN`)
}
for (const m of frontendPluginKeys) {
  if (!backendIcons.includes(m[1])) fail(`前端 pluginIcons.ts 键 ${m[1]} 不在后端 UI_ICONS 中`)
}
if (frontendPluginKeys.length !== backendIcons.length) {
  fail(`插件图标数量不一致：后端 ${backendIcons.length} vs 前端 ${frontendPluginKeys.length}`)
}

// ---- 3. 前端业务源码完整 dd-* 字面量校验 ----
function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (['.vue', '.ts', '.js'].includes(extname(entry)) && !entry.endsWith('.spec.ts')) out.push(full)
  }
  return out
}

let literalRefs = 0
for (const file of walk(frontendSrc)) {
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(/(['"`])(dd-[a-z0-9]+(?:-[a-z0-9]+)*)\1/g)) {
    const name = m[2]
    if (NON_ICON_LITERALS.has(name) || name.startsWith('dd-tok-')) continue
    literalRefs += 1
    if (!listed.has(name)) {
      const line = text.slice(0, m.index).split('\n').length
      fail(`${file.slice(frontendSrc.length + 1)}:${line} 引用了未注册的图标 ${name}`)
    }
  }
}

if (errors.length) {
  console.error(`DdIcon 契约校验失败（${errors.length} 项）：`)
  for (const e of errors) console.error(`  ✗ ${e}`)
  process.exit(1)
}

// ---- 4. 生成预览页 ----
const toInner = (svg) => svg.replace(/<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim()
const toSvg = (svg) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${toInner(svg)}</svg>`
const toSolidSvg = (svg) => `<svg viewBox="0 0 24 24" fill="currentColor">${toInner(svg)}</svg>`

const cell = (name, size) => `
    <div class="cell">
      <div class="glyph" style="font-size:${size}px">${toSvg(svgs.get(name))}${toSolidSvg(solidSvgs.get(name))}</div>
      <div class="label">${name}</div>
    </div>`
const section = (g) => `
  <section>
    <h2>${g.title}（${g.names.length}）</h2>
    <div class="grid">${g.names.map((n) => cell(n, 24)).join('')}</div>
    <div class="grid small"><h3>16px</h3>${g.names.map((n) => cell(n, 16)).join('')}</div>
  </section>`

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>DdIcon 图标评审页</title>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; }
  header { padding: 20px 28px 8px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p { margin: 0; color: #64748b; font-size: 13px; }
  section { padding: 12px 28px; }
  h2 { font-size: 15px; margin: 12px 0 8px; }
  h3 { font-size: 12px; color: #64748b; margin: 8px 0 4px; grid-column: 1 / -1; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
  .grid.small { margin-top: 8px; }
  .cell { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 6px; text-align: center; }
  .glyph svg { width: 1em; height: 1em; stroke-width: 1.5px; }
  .glyph svg + svg { margin-left: 4px; }
  .label { margin-top: 6px; font-size: 11px; color: #64748b; font-family: ui-monospace, monospace; word-break: break-all; }
  .dark { background: #0b1526; color: #e2e8f0; }
  .dark .cell { background: #101d33; border-color: #1e2c47; }
  .dark .label, .dark p, .dark h3 { color: #94a3b8; }
</style>
</head>
<body>
<header>
  <h1>DdIcon 图标评审页（${svgs.size} 个 × 线性/实心）</h1>
  <p>数据源：dingdong-icons；由 scripts/check-icons.mjs 生成。每格左线性右实心；上半浅色、下半深色。</p>
</header>
${groups.map(section).join('\n')}
<div class="dark">
<header><h1>深色底对照</h1><p>currentColor 随文字色；dd-accent 默认 #F59E0B，主应用内经 --dd-icon-accent 跟随主题。</p></header>
${groups.map(section).join('\n')}
</div>
</body>
</html>
`
writeFileSync(previewPath, html)
console.log(
  `DdIcon 契约校验通过：${svgs.size} 个图标（线性+实心）、${backendIcons.length} 个插件键、${literalRefs} 处源码字面量引用；预览页已生成`
)
