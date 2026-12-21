import type { Locale } from '@/i18n/locale'

export interface MatchTemplateDefaults {
  simple: string
  yaml: string
}

export const MATCH_TEMPLATE_DEFAULTS: Record<Locale, MatchTemplateDefaults> = {
  'zh-CN': {
    simple: `# 一行一条匹配规则；留空或 * 表示任意（表达式类型与表达式必填）
# 列顺序: 协议, 主机, 端口, 位置类型, 表达式类型, 表达式
# 规则之间为 OR；规则内各元素同时生效（AND）
# 示例: https, api.example.com, 443, path, keyword/i, /v1/items
# 示例: *, *, *, query:token, regex/i, ^[a-f0-9]{32}$
# 示例: http, *, *, header:authorization, keyword, Bearer
# 示例: *, *, *, json:user.name, keyword/full, alice
# 示例: *, *, *, form:role, keyword, admin
# 示例: *, *, *, xml:item.name, keyword, Beta
# 示例: *, *, *, body, keyword/i, password
# 单元素行（无逗号）= 仅匹配 URL path 的关键字包含，如 /admin
# 位置类型: path | query[:key] | header[:name] | json[:path] | xml[:path] | form[:key] | body | *
# 表达式类型: keyword[/i][/full] | regex[/i]（同时写 keyword 与 regex 时只认第一个出现的模式）`,
    yaml: `# 匹配配置 YAML 模板（规则之间 OR，规则内条件 AND）
# location 同简洁模式：path | query[:key] | header[:name] | json[:path] | xml[:path] | form[:key] | body | *
# type 为 keyword（可配 ignoreCase/fullMatch）或 regex（不支持 fullMatch）
# rules:
#   - protocol: https
#     host: api.example.com
#     port: 443
#     location: path
#     type: keyword
#     value: /v1/items
#     ignoreCase: true
#     fullMatch: false
#   - location: query:token
#     type: regex
#     value: ^[a-f0-9]{32}$
#   - location: json:user.name
#     type: keyword
#     value: alice`
  },
  'en-US': {
    simple: `# One match rule per line; blank or * means any (expression type and expression are required)
# Column order: protocol, host, port, location type, expression type, expression
# Rules are OR-ed; elements within a rule are AND-ed
# Example: https, api.example.com, 443, path, keyword/i, /v1/items
# Example: *, *, *, query:token, regex/i, ^[a-f0-9]{32}$
# Example: http, *, *, header:authorization, keyword, Bearer
# Example: *, *, *, json:user.name, keyword/full, alice
# Example: *, *, *, form:role, keyword, admin
# Example: *, *, *, xml:item.name, keyword, Beta
# Example: *, *, *, body, keyword/i, password
# Single-element line (no commas) = URL path keyword contains match, e.g. /admin
# Location type: path | query[:key] | header[:name] | json[:path] | xml[:path] | form[:key] | body | *
# Expression type: keyword[/i][/full] | regex[/i] (when both keyword and regex are present, only the first pattern is used)`,
    yaml: `# Match config YAML template (rules are OR-ed; conditions within a rule are AND-ed)
# location is the same as simple mode: path | query[:key] | header[:name] | json[:path] | xml[:path] | form[:key] | body | *
# type is keyword (supports ignoreCase/fullMatch) or regex (fullMatch is not supported)
# rules:
#   - protocol: https
#     host: api.example.com
#     port: 443
#     location: path
#     type: keyword
#     value: /v1/items
#     ignoreCase: true
#     fullMatch: false
#   - location: query:token
#     type: regex
#     value: ^[a-f0-9]{32}$
#   - location: json:user.name
#     type: keyword
#     value: alice`
  }
}
