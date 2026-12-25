import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { apiService } from '@/services/api'
import type { ScopeConfig, ScopeRule } from '@/services/api'
import {
  cloneScopeConfig,
  cloneScopeRule,
  createScopeRuleId,
  type ScopeRuleKind
} from './scopeRules'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import { mergeScopeRules, scopeSectionYaml } from './scopeSectionYaml'

interface Options {
  config: () => ScopeConfig
  commit: (next: ScopeConfig) => void
  notice: (message: string) => void
  fail: (message: string) => void
}

function decodeBase64Text(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** 目标域分区导入导出：导出当前分区为 YAML；导入经后端只读解析后弹「合并/覆盖」选择。 */
export function useScopeSectionIo(options: Options) {
  const { t } = useI18n()
  const busy = ref(false)
  const dialogOpen = ref(false)
  const pendingKind = ref<ScopeRuleKind>('includes')
  const pendingRules = ref<ScopeRule[]>([])

  async function exportSection(kind: ScopeRuleKind): Promise<void> {
    if (busy.value) return
    const rules = options.config()[kind]
    if (!rules.length) {
      options.fail(t('target.scopeErr.exportEmpty'))
      return
    }
    busy.value = true
    try {
      const path = await apiService.saveBinaryFile(
        new TextEncoder().encode(scopeSectionYaml(kind, rules)),
        {
          defaultPath: buildTimestampedFileName(
            kind === 'includes' ? 'dingdong-scope-includes' : 'dingdong-scope-excludes',
            'yaml'
          ),
          filters: [{ name: 'YAML', extensions: ['yaml', 'yml'] }]
        }
      )
      if (path) options.notice(t('target.scope.noticeExported', { count: rules.length }))
    } catch (cause) {
      options.fail(t('target.scopeErr.exportFail', { msg: messageOf(cause) }))
    } finally {
      busy.value = false
    }
  }

  async function requestImport(kind: ScopeRuleKind): Promise<void> {
    if (busy.value) return
    busy.value = true
    try {
      const path = await apiService.openFileDialog([
        { name: t('target.scope.filterYaml'), extensions: ['yaml', 'yml'] },
        { name: t('target.scope.filterAll'), extensions: ['*'] }
      ])
      if (!path) return
      const yaml = decodeBase64Text(await apiService.readTextFile(path))
      const rules = await apiService.scopeParseRulesYaml(yaml, kind)
      pendingKind.value = kind
      pendingRules.value = rules.map((rule) => ({ ...cloneScopeRule(rule), id: createScopeRuleId() }))
      dialogOpen.value = true
    } catch (cause) {
      options.fail(t('target.scopeErr.importFail', { msg: messageOf(cause) }))
    } finally {
      busy.value = false
    }
  }

  function applyImport(mode: 'merge' | 'replace'): void {
    const kind = pendingKind.value
    const imported = pendingRules.value
    dialogOpen.value = false
    pendingRules.value = []
    if (!imported.length) return
    const next = cloneScopeConfig(options.config())
    if (mode === 'replace') {
      next[kind] = imported.map(cloneScopeRule)
      options.commit(next)
      options.notice(t('target.scope.noticeReplaced', { count: imported.length }))
      return
    }
    const result = mergeScopeRules(next[kind], imported)
    next[kind] = result.rules
    options.commit(next)
    options.notice(
      t('target.scope.noticeImported', { added: result.added, skipped: result.skipped })
    )
  }

  return { busy, dialogOpen, pendingKind, pendingRules, exportSection, requestImport, applyImport }
}
