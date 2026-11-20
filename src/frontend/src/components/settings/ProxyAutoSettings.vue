<template>
  <div class="proxy-auto-settings">
    <section class="card">
      <header class="card-header">
        <h4 class="card-title">{{ t('proxyAuto.title') }}</h4>
        <p class="card-desc">{{ t('proxyAuto.desc') }}</p>
      </header>

      <div v-if="loading" class="loading-hint">
        <GSpinner type="circle" size="20" />
      </div>

      <div v-else class="editor-wrap">
        <ProxyAutoEditor ref="editorRef" :config="config" />
      </div>
    </section>

    <div class="actions">
      <span class="project-hint">{{ t('proxyAuto.settings.projectHint') }}</span>
      <GButton variant="primary" :loading="saving" :disabled="loading" @click="save">
        {{ t('proxyAuto.settings.save') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import GButton from '@/components/ui/basic/GButton.vue'
import GSpinner from '@/components/ui/feedback/GSpinner.vue'
import ProxyAutoEditor from '@/components/proxyAuto/ProxyAutoEditor.vue'
import type { ProxyAutoConfig } from '@/services/api'
import { useProxyAutoSettings } from './proxyAuto/useProxyAutoSettings'

const { t } = useI18n()
const { config, loading, saving, save: persist } = useProxyAutoSettings()

interface EditorExposed {
  snapshot: () => ProxyAutoConfig
}

const editorRef = ref<EditorExposed | null>(null)

const save = async () => {
  const snapshot = editorRef.value?.snapshot()
  if (snapshot) await persist(snapshot)
}
</script>

<style scoped>
.proxy-auto-settings {
  @apply flex flex-col gap-3 h-full min-h-[520px];
}
.card {
  @apply flex flex-1 flex-col min-h-0 bg-white border border-gray-200 rounded-lg overflow-hidden;
}
.card-header {
  @apply px-4 py-3 border-b border-gray-200 shrink-0;
}
.card-title {
  @apply text-sm font-semibold text-gray-800;
}
.card-desc {
  @apply text-xs text-gray-500 mt-1;
}
.loading-hint {
  @apply flex-1 flex items-center justify-center;
}
.editor-wrap {
  @apply flex-1 min-h-0;
}
.actions {
  @apply flex items-center justify-between gap-3 shrink-0;
}
.project-hint {
  @apply text-xs text-gray-400;
}
</style>
