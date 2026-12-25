<template>
  <div class="proxy-auto-settings">
    <div class="page-toolbar">
      <ScopedScopeBar
        v-model:scope="scope"
        :project-override="projectOverride"
        :clearing="clearing"
        @clear="handleClearProject"
      />
      <div class="toolbar-actions">
        <GButton size="sm" variant="secondary" :disabled="saving" @click="resetEditor">
          {{ t('settings.scope.undo') }}
        </GButton>
        <GButton size="sm" variant="primary" :loading="saving" @click="save">
          {{ t('settings.scope.save') }}
        </GButton>
      </div>
    </div>

    <section class="card">
      <div v-if="loading" class="loading-hint">
        <GSpinner type="circle" size="20" />
      </div>
      <div v-else class="editor-wrap">
        <ProxyAutoEditor ref="editorRef" :config="config" @import="handleImport" />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSpinner from 'dingdong-ui/components/feedback/GSpinner.vue'
import ProxyAutoEditor from '@/components/proxyAuto/ProxyAutoEditor.vue'
import {
  defaultProxyAutoConfig,
  normalizeProxyAutoConfig,
  type ProxyAutoConfig
} from '@/services/api'
import ScopedScopeBar from '@/components/modules/settings/ScopedScopeBar.vue'
import { useScopedSettings } from '@/components/modules/composables/useScopedSettings'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'

const { t } = useI18n()
const {
  scope,
  loading,
  saving,
  clearing,
  projectOverride,
  levelConfig,
  save: persistScoped,
  clearProject
} = useScopedSettings('proxyAuto')

const config = ref<ProxyAutoConfig>(defaultProxyAutoConfig())
const editorRef = ref<{ reset: () => void; snapshot: () => ProxyAutoConfig } | null>(null)

watch(
  levelConfig,
  (value) => {
    config.value = value
      ? normalizeProxyAutoConfig(value as Partial<ProxyAutoConfig>)
      : defaultProxyAutoConfig()
  },
  { immediate: true }
)

function resetEditor(): void {
  editorRef.value?.reset()
}

async function save(): Promise<void> {
  const snapshot = editorRef.value?.snapshot()
  if (snapshot) await persistScoped(snapshot)
}

async function handleClearProject(): Promise<void> {
  await clearProject()
  resetEditor()
}

// 空态「载入设置」瓦片：与弹窗齿轮菜单同一 YAML 导入链路，
// 设置页语义为载入进草稿（经 config watch 重置编辑器），由「保存」落盘
async function handleImport(): Promise<void> {
  try {
    const path = await ipcApiService.openFileDialog([
      { name: 'YAML', extensions: ['yaml', 'yml'] }
    ])
    if (!path) return
    const raw = await ipcApiService.proxyAutoLoadFile(path)
    config.value = normalizeProxyAutoConfig(raw)
    toast.success(t('proxyAuto.gear.loaded'))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    toast.error(t('proxyAuto.gear.loadFailed', { message }))
  }
}
</script>

<style scoped>
.proxy-auto-settings {
  @apply flex flex-col gap-3 h-full min-h-[520px];
}
.page-toolbar {
  @apply flex flex-wrap items-center justify-between gap-2 shrink-0;
}
.toolbar-actions {
  @apply flex items-center gap-2;
}
.card {
  @apply flex flex-1 flex-col min-h-0 bg-white border border-gray-200 rounded-lg overflow-hidden;
}
.loading-hint {
  @apply flex-1 flex items-center justify-center;
}
.editor-wrap {
  @apply flex-1 min-h-0;
}
</style>