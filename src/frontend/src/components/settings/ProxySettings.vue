<template>
  <div class="proxy-settings">
    <section class="card">
      <header class="card-header">
        <h4 class="card-title">{{ t('settings.proxyPage.title') }}</h4>
        <p class="card-desc">{{ t('settings.proxyPage.desc') }}</p>
      </header>

      <div class="status-row">
        <span class="status-dot" :class="running ? 'on' : 'off'" />
        <span>{{ running ? t('settings.proxyPage.running') : t('settings.proxyPage.stopped') }}</span>
        <span v-if="listenerSummary" class="status-detail">{{ listenerSummary }}</span>
      </div>

      <div class="editor">
        <p class="hint">
          {{ t('layout.status.listener.hint1') }}
          {{ t('layout.status.listener.hint2') }}
        </p>
        <p v-if="running" class="hint warn">{{ t('layout.status.listener.hint3') }}</p>
        <ListenerRowsEditor v-model="drafts" :disabled="saving" />
        <p v-if="localError" class="error" role="alert">{{ localError }}</p>
      </div>

      <div v-if="firewall?.supported" class="firewall">
        <div class="firewall-head">
          <span class="status-dot" :class="firewall.rulePresent ? 'on' : 'off'" />
          <span class="firewall-title">{{ t('settings.proxyPage.firewallTitle') }}</span>
          <span>
            {{ firewall.rulePresent ? t('settings.proxyPage.firewallOk') : t('settings.proxyPage.firewallMissing') }}
          </span>
          <span class="status-detail">{{ firewall.exePath }}</span>
        </div>
        <p class="hint">{{ t('settings.proxyPage.firewallHint') }}</p>
        <div class="action-buttons">
          <GButton
            variant="secondary"
            :loading="firewallBusy"
            :disabled="firewallBusy"
            @click="fixFirewall"
          >
            {{ t('settings.proxyPage.firewallAdd') }}
          </GButton>
        </div>
      </div>
    </section>

    <div class="actions">
      <span class="apply-hint">{{ t('settings.proxyPage.applyHint') }}</span>
      <div class="action-buttons">
        <GButton variant="secondary" :disabled="saving" @click="resetDrafts">
          {{ t('settings.proxyPage.reset') }}
        </GButton>
        <GButton variant="primary" :loading="saving" @click="save">
          {{ t('settings.proxyPage.save') }}
        </GButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import ListenerRowsEditor from '@/components/status/ListenerRowsEditor.vue'
import { toast } from '@/composables/useToast'
import { proxyStore } from '@/stores/proxy'
import {
  createListenerDrafts,
  validateListenerDrafts,
  type ListenerDraft
} from '@/utils/proxyListeners'

const { t } = useI18n()
const drafts = ref<ListenerDraft[]>(createListenerDrafts([]))
const localError = ref('')
const saving = proxyStore.saving
const running = proxyStore.running
const firewall = proxyStore.firewall
const firewallBusy = proxyStore.firewallBusy

const listenerSummary = computed(() =>
  proxyStore.configured.value.map((listener) => `${listener.host}:${listener.port}`).join('，')
)
const validation = computed(() => validateListenerDrafts(drafts.value))

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function resetDrafts(): void {
  drafts.value = createListenerDrafts(proxyStore.configured.value)
  localError.value = ''
}

onMounted(async () => {
  void proxyStore.refreshFirewall()
  try {
    await proxyStore.loadConfig()
  } catch (cause) {
    localError.value = t('settings.proxyPage.loadFailed', { message: messageOf(cause) })
  }
  resetDrafts()
})

async function fixFirewall(): Promise<void> {
  await proxyStore.ensureFirewall(false)
}

async function save(): Promise<void> {
  if (validation.value.error) {
    localError.value = validation.value.error
    return
  }
  try {
    const restarted = await proxyStore.saveListeners(validation.value.listeners)
    toast.success(
      restarted
        ? t('layout.status.listener.savedRestarted')
        : t('layout.status.listener.saved')
    )
    localError.value = ''
    resetDrafts()
  } catch (cause) {
    localError.value = proxyStore.lastError.value ?? messageOf(cause)
  }
}
</script>

<style scoped>
.proxy-settings {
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
.status-row {
  @apply flex flex-wrap items-center gap-2 px-4 py-2 text-xs text-gray-600
         border-b border-gray-100 bg-gray-50 shrink-0;
}
.status-dot {
  @apply h-2 w-2 rounded-full bg-gray-400;
}
.status-dot.on {
  @apply bg-emerald-500;
}
.status-detail {
  @apply font-mono text-gray-500;
}
.editor {
  @apply flex flex-col gap-3 p-4 overflow-auto;
}
.firewall {
  @apply flex flex-col gap-2 px-4 py-3 border-t border-gray-200 bg-gray-50 shrink-0;
}
.firewall-head {
  @apply flex flex-wrap items-center gap-2 text-xs text-gray-600;
}
.firewall-title {
  @apply text-sm font-semibold text-gray-800;
}
.hint {
  @apply text-xs leading-5 text-gray-500;
}
.hint.warn {
  @apply text-amber-600;
}
.error {
  @apply text-xs leading-5 text-red-600;
}
.actions {
  @apply flex items-center justify-between gap-3 shrink-0;
}
.apply-hint {
  @apply text-xs text-gray-400;
}
.action-buttons {
  @apply flex items-center gap-2;
}
</style>