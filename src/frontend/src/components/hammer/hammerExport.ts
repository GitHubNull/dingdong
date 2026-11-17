import type { HammerResultRow } from '@/services/api'

/** 行标记色 → Tailwind 背景类（白名单，脚本可自定义颜色名）。 */
export function markColorClass(color: string): string {
  switch (color.toLowerCase()) {
    case 'red':
      return 'bg-red-100'
    case 'orange':
      return 'bg-orange-100'
    case 'yellow':
      return 'bg-yellow-100'
    case 'green':
      return 'bg-green-100'
    case 'blue':
      return 'bg-blue-100'
    case 'purple':
      return 'bg-purple-100'
    default:
      return color ? 'bg-gray-100' : ''
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const HTML_HEAD = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Dingdong Hammer Report</title>
<style>
body{font-family:sans-serif;margin:24px;color:#222}
table{border-collapse:collapse;width:100%;font-size:12px}
th,td{border:1px solid #ddd;padding:4px 8px;text-align:left;vertical-align:top}
th{background:#f5f5f5}
pre{white-space:pre-wrap;margin:0;font-family:monospace}
</style></head><body>
<h1>Dingdong Hammer Report</h1>
<table><thead><tr>
<th>#</th><th>VU</th><th>Status</th><th>Length</th><th>Time(ms)</th><th>Req time</th><th>Resp time</th><th>Note</th>
</tr></thead><tbody>`

export function buildHtmlReport(rows: HammerResultRow[]): string {
  const body = rows
    .map(
      (row) =>
        `<tr>${[
          row.id,
          row.vu,
          row.statusCode,
          row.length,
          row.durationMs,
          escapeHtml(row.requestTime),
          escapeHtml(row.responseTime),
          escapeHtml(row.markNote || row.note)
        ]
          .map((cell) => `<td>${cell}</td>`)
          .join('')}</tr>`
    )
    .join('\n')
  return `${HTML_HEAD}${body}</tbody></table></body></html>`
}

export function buildMarkdownReport(rows: HammerResultRow[]): string {
  const header =
    '| # | VU | Status | Length | Time(ms) | Req time | Resp time | Note |\n' +
    '|---|---|---|---|---|---|---|---|\n'
  const body = rows
    .map((row) => {
      const note = (row.markNote || row.note).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
      return `| ${row.id} | ${row.vu} | ${row.statusCode} | ${row.length} | ${row.durationMs} | ${row.requestTime} | ${row.responseTime} | ${note} |`
    })
    .join('\n')
  return `${header}${body}\n`
}
