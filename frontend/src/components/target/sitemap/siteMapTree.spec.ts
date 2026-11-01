import { describe, expect, it } from 'vitest'
import { buildSiteMapTree, hostNodeKey, type SiteMapNode } from './siteMapTree'
import type { SiteMapHost } from '@/services/api'

function makeHost(overrides: Partial<SiteMapHost> = {}): SiteMapHost {
  return {
    host: 'example.com',
    isTls: true,
    port: 443,
    requestCount: 0,
    okCount: 0,
    errorCount: 0,
    paths: [],
    ...overrides
  }
}

function makePath(path: string, requestCount = 1, okCount = 1, errorCount = 0) {
  return { path, requestCount, okCount, errorCount }
}

function findByLabel(nodes: SiteMapNode[], label: string): SiteMapNode | undefined {
  return nodes.find((node) => node.label === label)
}

describe('hostNodeKey', () => {
  it('builds scheme host port origin', () => {
    expect(hostNodeKey(makeHost())).toBe('https://example.com:443')
    expect(hostNodeKey(makeHost({ isTls: false, port: 80 }))).toBe('http://example.com:80')
  })
})

describe('buildSiteMapTree', () => {
  it('returns empty roots for empty hosts', () => {
    expect(buildSiteMapTree([])).toEqual([])
  })

  it('builds nested directories and accumulates counts', () => {
    const tree = buildSiteMapTree([
      makeHost({
        requestCount: 3,
        okCount: 2,
        errorCount: 1,
        paths: [
          makePath('/api/users/1', 2, 1, 1),
          makePath('/api/users/2', 1, 1, 0),
          makePath('/about', 1, 1, 0)
        ]
      })
    ])

    expect(tree).toHaveLength(1)
    const root = tree[0]
    expect(root.kind).toBe('host')
    expect(root.label).toBe('https://example.com:443')
    expect(root.count).toBe(3)
    expect(root.okCount).toBe(2)
    expect(root.errorCount).toBe(1)

    const api = findByLabel(root.children, 'api')
    expect(api?.kind).toBe('dir')
    expect(api?.pathPrefix).toBe('/api')
    expect(api?.count).toBe(3)
    expect(api?.okCount).toBe(2)
    expect(api?.errorCount).toBe(1)

    const users = findByLabel(api?.children ?? [], 'users')
    expect(users?.count).toBe(3)
    const leaf = findByLabel(users?.children ?? [], '1')
    expect(leaf?.kind).toBe('path')
    expect(leaf?.pathPrefix).toBe('/api/users/1')
    expect(leaf?.count).toBe(2)

    const about = findByLabel(root.children, 'about')
    expect(about?.kind).toBe('path')
    expect(about?.children).toEqual([])
  })

  it('sorts hosts and children alphabetically with directories and paths mixed', () => {
    const tree = buildSiteMapTree([
      makeHost({ host: 'b.test', paths: [makePath('/z')] }),
      makeHost({ host: 'a.test', paths: [makePath('/b/2'), makePath('/a'), makePath('/b/1')] })
    ])
    expect(tree.map((node) => node.host)).toEqual(['a.test', 'b.test'])
    const a = tree[0]
    expect(a.children.map((node) => node.label)).toEqual(['a', 'b'])
    const b = findByLabel(a.children, 'b')
    expect(b?.children.map((node) => node.label)).toEqual(['1', '2'])
  })

  it('skips hosts and paths without values and keeps root counts from host aggregate', () => {
    const tree = buildSiteMapTree([
      makeHost({ host: '', paths: [makePath('/x')] }),
      makeHost({ requestCount: 2, paths: [makePath('', 5), makePath('/', 2)] })
    ])
    expect(tree).toHaveLength(1)
    expect(tree[0].count).toBe(2)
    expect(tree[0].children).toEqual([])
  })

  it('merges segments shared across paths under one node', () => {
    const tree = buildSiteMapTree([
      makeHost({ paths: [makePath('/static/app.js'), makePath('/static/lib.js')] })
    ])
    const staticDir = findByLabel(tree[0].children, 'static')
    expect(staticDir?.count).toBe(2)
    expect(staticDir?.children.map((node) => node.label)).toEqual(['app.js', 'lib.js'])
  })
})
