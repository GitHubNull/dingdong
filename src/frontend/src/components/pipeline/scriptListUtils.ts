import type { PipelineScript } from '@/services/api/pipelineTypes'

export type ScriptSortField = 'order' | 'name' | 'createdAt' | 'updatedAt'
export type ScriptSortDir = 'asc' | 'desc'

export function nextScriptOrder(scripts: PipelineScript[]): number {
  return (
    scripts.reduce((max, script) => Math.max(max, Number.isFinite(script.order) ? script.order : 0), 0) + 1
  )
}

export function filterScripts(scripts: PipelineScript[], query: string): PipelineScript[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return scripts
  return scripts.filter((script) =>
    [script.name, script.description, script.source, script.id].some((field) =>
      (field || '').toLowerCase().includes(needle)
    )
  )
}

function compareName(a: string, b: string): number {
  return a.localeCompare(b, 'zh-Hans-CN', { numeric: true, sensitivity: 'base' })
}

export function sortScripts(
  scripts: PipelineScript[],
  field: ScriptSortField,
  dir: ScriptSortDir
): PipelineScript[] {
  const sign = dir === 'asc' ? 1 : -1
  return scripts
    .map((script, index) => ({ script, index }))
    .sort((left, right) => {
      const a = left.script
      const b = right.script
      let cmp = 0
      if (field === 'order') {
        cmp = a.order - b.order
      } else if (field === 'name') {
        cmp = compareName(a.name || '', b.name || '')
      } else {
        const av = field === 'createdAt' ? a.createdAt : a.updatedAt
        const bv = field === 'createdAt' ? b.createdAt : b.updatedAt
        if (!av && !bv) cmp = 0
        else if (!av) return 1
        else if (!bv) return -1
        else cmp = av.localeCompare(bv)
      }
      if (cmp !== 0) return cmp * sign
      return left.index - right.index
    })
    .map((item) => item.script)
}

export function filterAndSortScripts(
  scripts: PipelineScript[],
  query: string,
  field: ScriptSortField,
  dir: ScriptSortDir
): PipelineScript[] {
  return sortScripts(filterScripts(scripts, query), field, dir)
}
