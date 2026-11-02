import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const config = JSON.parse(fs.readFileSync(path.join(root, 'scripts/file-length-limits.json'), 'utf8'))
const baselinePath = path.join(root, 'scripts/file-length-baseline.json')
const baseline = fs.existsSync(baselinePath)
  ? JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
  : {}

const writeBaseline = process.argv.includes('--write-baseline')
const reportOnly = process.argv.includes('--report')

const failures = []
const warnings = []
const overLimit = []
const nextBaseline = {}

function countLines(text) {
  if (!text) return 0
  const lines = text.split(/\r?\n/)
  return text.endsWith('\n') ? lines.length - 1 : lines.length
}

function blockLines(source, tag) {
  const match = source.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'))
  return match ? countLines(match[1].trim()) : 0
}

function isExcluded(relativePath) {
  const normalized = `/${relativePath.replaceAll('\\', '/')}/`
  return config.exclude.some((pattern) => normalized.includes(pattern))
}

function walk(target) {
  if (!fs.existsSync(target)) return []
  const stat = fs.statSync(target)
  if (stat.isFile()) return [target]
  const files = []
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (entry.name === '.git') continue
    const fullPath = path.join(target, entry.name)
    const relativePath = path.relative(root, fullPath)
    if (isExcluded(relativePath)) continue
    if (entry.isDirectory()) {
      files.push(...walk(fullPath))
    } else if (entry.isFile()) {
      files.push(fullPath)
    }
  }
  return files
}

function limitFor(file) {
  return config.limits[path.extname(file).toLowerCase()] ?? null
}

const files = config.scan.flatMap((target) => walk(path.join(root, target)))

for (const file of files) {
  const relativePath = path.relative(root, file)
  const extension = path.extname(file).toLowerCase()

  if (extension === '.md') {
    const markdown = fs.readFileSync(file, 'utf8')
    const markdownLines = countLines(markdown)
    if (markdownLines > config.markdownMax) {
      const message = `${relativePath}: ${markdownLines}/${config.markdownMax} (Markdown advisory)`
      if (config.markdownBlocking) failures.push(message)
      else warnings.push(message)
    }
    continue
  }

  const limit = limitFor(file)
  if (!limit) continue

  const source = fs.readFileSync(file, 'utf8')
  const lines = countLines(source)

  const scriptLines = extension === '.vue' ? blockLines(source, 'script') : 0
  const styleLines = extension === '.vue' ? blockLines(source, 'style') : 0
  const scriptOver = scriptLines > config.vue.scriptMax
  const styleOver = styleLines > config.vue.styleMax
  const fileOver = lines > limit || lines > config.globalMax
  const blockOver = scriptOver || styleOver

  if (writeBaseline) {
    if (fileOver || blockOver) {
      nextBaseline[relativePath] = {
        lines,
        limit: Math.min(limit, config.globalMax),
        ...(scriptLines ? { script: scriptLines } : {}),
        ...(styleLines ? { style: styleLines } : {})
      }
    }
    continue
  }

  if (reportOnly) {
    if (fileOver || blockOver) {
      overLimit.push({
        file: relativePath,
        lines,
        limit: Math.min(limit, config.globalMax),
        script: scriptLines,
        style: styleLines
      })
    }
    continue
  }

  const base = baseline[relativePath]
  if (base) {
    if (lines > base.lines) {
      failures.push(`${relativePath}: grew ${base.lines} -> ${lines} (baseline may only shrink)`)
    }
    if (base.script !== undefined && scriptLines > base.script) {
      failures.push(`${relativePath}: <script> grew ${base.script} -> ${scriptLines}`)
    }
    if (base.style !== undefined && styleLines > base.style) {
      failures.push(`${relativePath}: <style> grew ${base.style} -> ${styleLines}`)
    }
    if (!fileOver && !blockOver) {
      warnings.push(`${relativePath}: now within limits, remove from baseline`)
    }
    continue
  }

  if (fileOver || blockOver) {
    const details = [
      `${lines}/${Math.min(limit, config.globalMax)} lines`,
      scriptOver ? `<script> ${scriptLines}/${config.vue.scriptMax}` : '',
      styleOver ? `<style> ${styleLines}/${config.vue.styleMax}` : ''
    ].filter(Boolean)
    failures.push(`${relativePath}: ${details.join(', ')}`)
  }
}

if (writeBaseline) {
  const ordered = Object.fromEntries(Object.entries(nextBaseline).sort(([a], [b]) => a.localeCompare(b)))
  fs.writeFileSync(baselinePath, `${JSON.stringify(ordered, null, 2)}\n`)
  console.log(`Wrote baseline with ${Object.keys(ordered).length} file(s).`)
  process.exit(0)
}

if (reportOnly) {
  overLimit.sort((a, b) => b.lines - a.lines)
  for (const item of overLimit) {
    const details = [
      `${item.lines}/${item.limit}`,
      item.script ? `script ${item.script}/${config.vue.scriptMax}` : '',
      item.style ? `style ${item.style}/${config.vue.styleMax}` : ''
    ].filter(Boolean)
    console.log(`${item.file}: ${details.join(', ')}`)
  }
  console.log(`\n${overLimit.length} file(s) over per-language limits.`)
  process.exit(0)
}

for (const warning of warnings) {
  console.warn(`warn: ${warning}`)
}

if (failures.length > 0) {
  console.error('Code size gate failed:')
  for (const failure of failures) console.error(`  - ${failure}`)
  console.error('\nSplit files by responsibility; do not bypass this gate.')
  process.exit(1)
}

console.log(`Code size gate passed (${files.length} scanned, ${Object.keys(baseline).length} baselined).`)
