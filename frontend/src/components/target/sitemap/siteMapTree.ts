import type { SiteMapHost } from '@/services/api'

export type SiteMapNodeKind = 'host' | 'dir' | 'path'

export interface SiteMapNode {
  key: string
  label: string
  kind: SiteMapNodeKind
  host: string
  isTls: boolean
  pathPrefix: string | null
  depth: number
  count: number
  okCount: number
  errorCount: number
  children: SiteMapNode[]
}

export function hostNodeKey(host: SiteMapHost): string {
  const scheme = host.isTls ? 'https' : 'http'
  return `${scheme}://${host.host}:${host.port}`
}

export function buildSiteMapTree(hosts: SiteMapHost[]): SiteMapNode[] {
  const roots: SiteMapNode[] = []
  for (const host of hosts) {
    if (!host.host) continue
    const root = createNode(hostNodeKey(host), hostNodeKey(host), 'host', host, null, 0)
    root.count = host.requestCount
    root.okCount = host.okCount
    root.errorCount = host.errorCount
    for (const entry of host.paths) {
      if (!entry.path) continue
      insertPath(root, host, entry.path, entry)
    }
    sortTree(root)
    roots.push(root)
  }
  roots.sort((a, b) => a.label.localeCompare(b.label))
  return roots
}

function createNode(
  key: string,
  label: string,
  kind: SiteMapNodeKind,
  host: SiteMapHost,
  pathPrefix: string | null,
  depth: number
): SiteMapNode {
  return {
    key,
    label,
    kind,
    host: host.host,
    isTls: host.isTls,
    pathPrefix,
    depth,
    count: 0,
    okCount: 0,
    errorCount: 0,
    children: []
  }
}

interface PathCounts {
  requestCount: number
  okCount: number
  errorCount: number
}

function insertPath(root: SiteMapNode, host: SiteMapHost, path: string, counts: PathCounts) {
  const segments = path.split('/').filter(Boolean)
  let current = root
  let prefix = ''
  segments.forEach((segment, index) => {
    prefix += `/${segment}`
    const isLeaf = index === segments.length - 1
    const kind: SiteMapNodeKind = isLeaf ? 'path' : 'dir'
    const key = `${root.key}${prefix}`
    let child = current.children.find((node) => node.key === key)
    if (!child) {
      child = createNode(key, segment, kind, host, prefix, current.depth + 1)
      current.children.push(child)
    }
    child.count += counts.requestCount
    child.okCount += counts.okCount
    child.errorCount += counts.errorCount
    current = child
  })
}

function sortTree(node: SiteMapNode) {
  node.children.sort(
    (a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }) || a.key.localeCompare(b.key)
  )
  node.children.forEach(sortTree)
}
