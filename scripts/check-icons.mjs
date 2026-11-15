#!/usr/bin/env node
/**
 * DdIcon 图标校验 + 预览页生成（零依赖）。
 *
 * 校验规则：
 *  1. 文件名符合 dd-<kebab>.svg；
 *  2. 线性版：根 <svg> 带 viewBox="0 0 24 24"、fill="none"、stroke="currentColor"、round 端点；
 *     实心版（solid/ 子目录）：根 <svg> 带 viewBox 且 fill="currentColor"（剪影 + evenodd 镂空）；
 *  3. 无内联颜色（hex/rgb/named-color），点缀段用 class="dd-accent" 标记；
 *  4. 磁盘上的 SVG 与 ddIconNames*.ts 清单完全一致（无缺失、无孤儿）；
 *  5. 实心版与线性版名称集合一一对应；
 *  6. 生成 src/frontend/icon-preview.html 评审页（深/浅底、线性/实心并排、RemixIcon 对照）。
 *
 * 用法：node scripts/check-icons.mjs   （由 src/frontend `pnpm run icons:check` 调用）
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const iconsDir = join(repoRoot, 'src/frontend/src/assets/icons')
const solidDir = join(iconsDir, 'solid')
const iconDir = join(repoRoot, 'src/frontend/src/components/ui/icon')
const previewPath = join(repoRoot, 'src/frontend/icon-preview.html')

const NAME_LIST_FILES = [
  'ddIconNamesNav.ts',
  'ddIconNamesPlugin.ts',
  'ddIconNamesDomain.ts',
  'ddIconNamesState.ts'
]

const errors = []

function fail(msg) {
  errors.push(msg)
}

// ---- 1. 收集磁盘 SVG（线性 + 实心） ----
const svgFiles = existsSync(iconsDir)
  ? readdirSync(iconsDir).filter((f) => f.endsWith('.svg')).sort()
  : []
if (!svgFiles.length) fail(`目录不存在或无 SVG：${iconsDir}`)

const svgs = new Map()
const solidSvgs = new Map()

function checkCommon(file, content, tag) {
  if (!/^<svg[\s>][\s\S]*<\/svg>$/.test(content)) fail(`${tag}${file}: 必须是单一 <svg> 根元素`)
  if (!/viewBox="0 0 24 24"/.test(content)) fail(`${tag}${file}: 缺少 viewBox="0 0 24 24"`)
  const stripped = content
    .replace(/class="[^"]*"/g, '')
    .replace(/currentColor/g, '')
    .replace(/fill="none"/g, '')
  if (/#[0-9a-fA-F]{3,8}\b/.test(stripped) || /rgb(a)?\(/.test(stripped) || /(stroke|fill)="(?!currentColor|none)[a-z]+"/.test(stripped)) {
    fail(`${tag}${file}: 存在内联颜色，点缀段请用 class="dd-accent"`)
  }
}

for (const file of svgFiles) {
  const name = file.replace(/\.svg$/, '')
  if (!/^dd-[a-z0-9]+(-[a-z0-9]+)*\.svg$/.test(file)) {
    fail(`文件名不符合 dd-<kebab>.svg 规范：${file}`)
    continue
  }
  const content = readFileSync(join(iconsDir, file), 'utf8').trim()
  svgs.set(name, content)
  checkCommon(file, content, '')

  if (!/<svg[^>]*\bfill="none"/.test(content)) fail(`${file}: 根 <svg> 需 fill="none"`)
  if (!/<svg[^>]*\bstroke="currentColor"/.test(content)) fail(`${file}: 根 <svg> 需 stroke="currentColor"`)
  if (!/<svg[^>]*stroke-linecap="round"/.test(content)) fail(`${file}: 根 <svg> 需 stroke-linecap="round"`)
  if (!/<svg[^>]*stroke-linejoin="round"/.test(content)) fail(`${file}: 根 <svg> 需 stroke-linejoin="round"`)
}

const solidFiles = existsSync(solidDir)
  ? readdirSync(solidDir).filter((f) => f.endsWith('.svg')).sort()
  : []
for (const file of solidFiles) {
  const name = file.replace(/\.svg$/, '')
  const tag = 'solid/'
  if (!/^dd-[a-z0-9]+(-[a-z0-9]+)*\.svg$/.test(file)) {
    fail(`文件名不符合 dd-<kebab>.svg 规范：${tag}${file}`)
    continue
  }
  const content = readFileSync(join(solidDir, file), 'utf8').trim()
  solidSvgs.set(name, content)
  checkCommon(file, content, tag)
  if (!/<svg[^>]*\bfill="currentColor"/.test(content)) fail(`${tag}${file}: 根 <svg> 需 fill="currentColor"`)
}

// 实心/线性名称一一对应
for (const name of svgs.keys()) {
  if (!solidSvgs.has(name)) fail(`缺少实心变体：solid/${name}.svg`)
}
for (const name of solidSvgs.keys()) {
  if (!svgs.has(name)) fail(`孤儿实心变体：solid/${name}.svg 没有对应线性版`)
}

// ---- 2. 与名称清单交叉核对 ----
const listed = new Map() // name -> 清单文件
for (const listFile of NAME_LIST_FILES) {
  const path = join(iconDir, listFile)
  if (!existsSync(path)) {
    fail(`清单文件缺失：${path}`)
    continue
  }
  const text = readFileSync(path, 'utf8')
  for (const m of text.matchAll(/'(dd-[a-z0-9-]+)'/g)) {
    const name = m[1]
    if (listed.has(name)) fail(`${name} 在多个清单中重复（${listed.get(name)} 与 ${listFile}）`)
    listed.set(name, listFile)
    if (!svgs.has(name)) fail(`${listFile} 列出 ${name}，但缺少对应 SVG 文件`)
  }
}
for (const name of svgs.keys()) {
  if (!listed.has(name)) fail(`磁盘存在孤儿图标 ${name}.svg，未登记进任何 ddIconNames*.ts 清单`)
}

// ---- 3. 输出结果 + 生成预览页 ----
if (errors.length) {
  console.error(`DdIcon 校验失败（${errors.length} 项）：`)
  for (const e of errors) console.error(`  ✗ ${e}`)
  process.exit(1)
}

const toInner = (svg) => svg.replace(/<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim()
const toSvg = (svg) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${toInner(svg)}</svg>`
const toSolidSvg = (svg) =>
  `<svg viewBox="0 0 24 24" fill="currentColor">${toInner(svg)}</svg>`
const groups = NAME_LIST_FILES.map((f) => ({
  title: f.replace(/^ddIconNames/, '').replace(/\.ts$/, ''),
  names: [...listed.entries()].filter(([, src]) => src === f).map(([name]) => name)
}))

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

const remixCompare = ['RiShieldCheckLine', 'RiSearchLine', 'RiSettings3Line', 'RiCrosshairLine', 'RiGlobalLine']
  .map((n) => `<div class="cell"><div class="label">${n}（对照）</div></div>`)
  .join('')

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
  .label { margin-top: 6px; font-size: 11px; color: #64748b; font-family: ui-monospace, monospace; word-break: break-all; }
  .dark { background: #0b1526; color: #e2e8f0; }
  .dark .cell { background: #101d33; border-color: #1e2c47; }
  .dark .label, .dark p, .dark h3 { color: #94a3b8; }
  .accent-note { margin-top: 12px; font-size: 12px; }
</style>
</head>
<body>
<header>
  <h1>DdIcon 图标评审页（${svgs.size} 个 × 线性/实心）</h1>
  <p>由 scripts/check-icons.mjs 生成；改动 SVG 后重新运行 pnpm run icons:check。每格左线性右实心；上半浅色、下半深色。</p>
</header>
${groups.map(section).join('\n')}
<section class="accent-note"><h2>对照</h2><div class="grid">${remixCompare}</div></section>
<div class="dark">
<header><h1>深色底对照</h1><p>currentColor 随文字色；dd-accent 固定琥珀 #F59E0B。</p></header>
${groups.map(section).join('\n')}
</div>
</body>
</html>
`
writeFileSync(previewPath, html)
console.log(`DdIcon 校验通过：${svgs.size} 个图标；预览页已生成 ${previewPath}`)
