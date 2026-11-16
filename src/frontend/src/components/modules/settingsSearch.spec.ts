import { describe, expect, it } from 'vitest'
import { filterSettingGroups, highlightSegments } from './settingsSearch'

interface TestItem {
  name: string
  title: string
  icon: string
  keywords: string[]
}

const groups = (): Array<{ title: string; items: TestItem[] }> => [
  {
    title: '基础设置',
    items: [
      { name: 'proxy', title: '代理设置', icon: 'a', keywords: ['端口', 'port', '监听'] },
      { name: 'certificate', title: '证书管理', icon: 'b', keywords: ['CA', '指纹'] }
    ]
  },
  {
    title: '网络',
    items: [
      { name: 'networkConnections', title: '连接', icon: 'c', keywords: ['上游代理', 'SOCKS5'] },
      { name: 'networkDns', title: 'DNS', icon: 'd', keywords: ['IPv4', '解析'] }
    ]
  },
  {
    title: '高级设置',
    items: [
      { name: 'logging', title: '日志设置', icon: 'e', keywords: ['滚动', '时间格式'] }
    ]
  }
]

const names = (result: Array<{ items: TestItem[] }>): string[] =>
  result.flatMap((group) => group.items.map((item) => item.name))

describe('filterSettingGroups', () => {
  it('空查询原样返回全部分组', () => {
    const input = groups()
    expect(filterSettingGroups(input, '  ')).toBe(input)
  })

  it('按条目标题过滤并丢弃空组', () => {
    const result = filterSettingGroups(groups(), '日志')
    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('高级设置')
    expect(names(result)).toEqual(['logging'])
  })

  it('关键词命中（「端口」→ 代理设置）', () => {
    expect(names(filterSettingGroups(groups(), '端口'))).toEqual(['proxy'])
  })

  it('分组标题命中时保留该组全部条目', () => {
    const result = filterSettingGroups(groups(), '网络')
    expect(result).toHaveLength(1)
    expect(names(result)).toEqual(['networkConnections', 'networkDns'])
  })

  it('大小写不敏感（英文关键词）', () => {
    expect(names(filterSettingGroups(groups(), 'socks5'))).toEqual(['networkConnections'])
    expect(names(filterSettingGroups(groups(), 'port'))).toEqual(['proxy'])
  })

  it('无匹配返回空数组', () => {
    expect(filterSettingGroups(groups(), '不存在的设置')).toEqual([])
  })

  it('保留条目上的其余字段', () => {
    const [group] = filterSettingGroups(groups(), '指纹')
    expect(group.items[0]).toMatchObject({ name: 'certificate', icon: 'b' })
  })
})

describe('highlightSegments', () => {
  it('空查询整段不命中', () => {
    expect(highlightSegments('代理设置', '')).toEqual([{ text: '代理设置', match: false }])
  })

  it('拆出命中段并保持大小写', () => {
    expect(highlightSegments('TLS 客户端证书', 'tls')).toEqual([
      { text: 'TLS', match: true },
      { text: ' 客户端证书', match: false }
    ])
  })

  it('多处命中逐段拆分', () => {
    expect(highlightSegments('日志日志', '志')).toEqual([
      { text: '日', match: false },
      { text: '志', match: true },
      { text: '日', match: false },
      { text: '志', match: true }
    ])
  })
})
