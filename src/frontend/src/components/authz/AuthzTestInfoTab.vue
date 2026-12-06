<template>
  <div class="testinfo-tab">
    <p class="hint-text">{{ t('authz.testInfo.hint') }}</p>

    <GTabs v-model="pane" :tabs="panes" compact class="info-tabs">
      <!-- 信息配置 -->
      <section v-if="pane === 'info'" class="card form-card">
        <div class="form-grid">
          <div class="row">
            <label class="field-label">{{ t('authz.testInfo.targetName') }}</label>
            <GInput v-model="draft.targetName" class="flex-1" />
          </div>
          <div class="row">
            <label class="field-label">{{ t('authz.testInfo.targetEntry') }}</label>
            <GInput
              v-model="draft.targetEntry"
              class="flex-1"
              :placeholder="t('authz.testInfo.targetEntryHint')"
            />
          </div>
          <div class="row">
            <label class="field-label">{{ t('authz.testInfo.timeRange') }}</label>
            <GInput
              v-model="draft.timeRange"
              class="flex-1"
              :placeholder="t('authz.testInfo.timeRangeHint')"
            />
          </div>
          <div class="row">
            <label class="field-label">{{ t('authz.testInfo.tester') }}</label>
            <GInput v-model="draft.tester" class="flex-1" />
          </div>
          <div class="row">
            <label class="field-label">{{ t('authz.testInfo.reportTitle') }}</label>
            <GInput
              :model-value="draft.useDefaultTitle ? t('authz.testInfo.defaultTitle') : draft.reportTitle"
              :disabled="draft.useDefaultTitle"
              class="flex-1"
              @update:model-value="draft.reportTitle = $event"
            />
            <GSwitch v-model="draft.useDefaultTitle" size="small">
              <span class="switch-label">{{ t('authz.testInfo.useDefaultTitle') }}</span>
            </GSwitch>
          </div>
          <div class="row">
            <label class="field-label">{{ t('authz.testInfo.reportSubtitle') }}</label>
            <GInput v-model="draft.reportSubtitle" class="flex-1" />
          </div>
        </div>
      </section>

      <!-- 目标截图 -->
      <section v-else class="card shots-card">
        <div class="panel-head">
          <span class="card-title">{{ t('authz.testInfo.screenshots') }}</span>
          <GButton variant="secondary" size="sm" @click="addScreenshot">
            <template #icon><RiAddLine size="14" /></template>
            {{ t('authz.testInfo.addScreenshot') }}
          </GButton>
        </div>
        <ul v-if="draft.screenshots.length > 0" class="shot-list">
          <li v-for="(path, index) in draft.screenshots" :key="path" class="shot-row">
            <span class="shot-path">{{ path }}</span>
            <GButton variant="icon" size="xs" icon-only :title="t('authz.rule.delete')" @click="removeScreenshot(index)">
              <RiDeleteBinLine size="14" />
            </GButton>
          </li>
        </ul>
        <div v-else class="empty-area">
          <GEmpty :description="t('authz.testInfo.noScreenshots')">
            <template #actions>
              <button class="empty-action" @click="addScreenshot">
                <RiAddLine size="26" />
                <span>{{ t('authz.testInfo.addScreenshot') }}</span>
              </button>
            </template>
          </GEmpty>
        </div>
      </section>
    </GTabs>

    <div class="action-row">
      <GButton variant="primary" size="sm" :loading="saving" @click="save">
        {{ t('authz.testInfo.save') }}
      </GButton>
      <GButton variant="secondary" size="sm" @click="clearOpen = true">
        {{ t('authz.testInfo.clear') }}
      </GButton>
    </div>

    <GConfirm
      v-model="clearOpen"
      :title="t('authz.testInfo.clear')"
      :content="t('authz.testInfo.clearConfirm')"
      type="warning"
      :confirm-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      @confirm="confirmClear"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiDeleteBinLine } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import { messageOf } from '@/components/authz/authzYaml'
import { useToast } from '@/composables/useToast'
import { apiService } from '@/services/api'
import type { AuthzTestInfo } from '@/services/api'
import { authzExtStore } from '@/stores/authzExt'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const pane = ref('info')
const panes = computed(() => [
  { name: 'info', label: t('authz.testInfo.title') },
  { name: 'shots', label: t('authz.testInfo.screenshots') }
])

const draft = reactive<AuthzTestInfo>({
  targetName: '',
  targetEntry: '',
  timeRange: '',
  tester: '',
  reportTitle: '',
  useDefaultTitle: true,
  reportSubtitle: '',
  screenshots: []
})
const saving = ref(false)
const clearOpen = ref(false)

function syncFromStore(): void {
  const info = authzExtStore.testInfo.value
  draft.targetName = info.targetName
  draft.targetEntry = info.targetEntry
  draft.timeRange = info.timeRange
  draft.tester = info.tester
  draft.reportTitle = info.reportTitle
  draft.useDefaultTitle = info.useDefaultTitle
  draft.reportSubtitle = info.reportSubtitle
  draft.screenshots = [...info.screenshots]
}

async function addScreenshot(): Promise<void> {
  try {
    const path = await apiService.openFileDialog([
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp'] }
    ])
    if (path && !draft.screenshots.includes(path)) draft.screenshots.push(path)
  } catch (cause) {
    toastError(messageOf(cause))
  }
}

function removeScreenshot(index: number): void {
  draft.screenshots.splice(index, 1)
}

async function save(): Promise<void> {
  saving.value = true
  try {
    await authzExtStore.saveTestInfo({ ...draft, screenshots: [...draft.screenshots] })
    success(t('authz.testInfo.saved'))
  } finally {
    saving.value = false
  }
}

async function confirmClear(): Promise<void> {
  await authzExtStore.clearTestInfo()
  syncFromStore()
}

onMounted(async () => {
  await authzExtStore.ensureLoaded()
  syncFromStore()
})
</script>

<style scoped>
.testinfo-tab {
  @apply flex h-full min-h-0 flex-col gap-2 p-3;
}

.hint-text {
  @apply shrink-0 text-[11px] text-gray-400;
}

.info-tabs {
  @apply min-h-0 flex-1;
}

.card {
  @apply rounded-lg border border-gray-200 bg-white p-4;
}

.form-card {
  @apply mt-2;
}

.form-grid {
  @apply flex max-w-2xl flex-col gap-3 py-1;
}

.row {
  @apply flex items-center gap-3;
}

.field-label {
  @apply w-20 shrink-0 text-xs text-gray-500;
}

.switch-label {
  @apply whitespace-nowrap text-xs text-gray-500;
}

.shots-card {
  @apply mt-2 flex h-[calc(100%-0.5rem)] min-h-0 flex-col;
}

.panel-head {
  @apply mb-2 flex shrink-0 items-center justify-between;
}

.card-title {
  @apply text-xs font-semibold text-gray-700;
}

.shot-list {
  @apply flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto;
}

.shot-row {
  @apply flex shrink-0 items-center gap-2 rounded border border-gray-100 px-2 py-1.5;
}

.shot-path {
  @apply flex-1 truncate font-mono text-xs text-gray-600;
}

.empty-area {
  @apply flex min-h-0 flex-1 items-center justify-center;
}

.empty-action {
  @apply mx-1 flex h-20 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-500 hover:border-blue-400 hover:text-blue-500;
}

.action-row {
  @apply flex shrink-0 items-center gap-2;
}
</style>
