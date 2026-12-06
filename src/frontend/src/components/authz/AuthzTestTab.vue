<!--
  权限测试「测试」页：对标 repeaterManger 主页三栏布局。
  左上基准报文表 + 左下越权记录 + 右侧工具条/请求编辑器/响应查看器/状态栏。
-->
<template>
  <div class="authz-test-tab" @keydown.ctrl.enter.prevent="send">
    <ResizableRepeaterLayout storage-key="dingdong_authz_layout">
      <template #original-requests>
        <AuthzBaselineTable />
      </template>
      <template #replay-history>
        <AuthzResultFlatTable />
      </template>
      <template #content>
        <div class="editor-side">
          <AuthzTestToolbar />
          <div class="editor-body">
            <HttpMessageViewer
              :request="draftRequest"
              :response="draftResponse"
              :view-mode="viewMode"
              :font-settings="fontSettings"
              readonly
              :request-readonly="false"
              @update-request-bytes="authzTestStore.updateDraftRequestBytes($event)"
              @copy="() => {}"
              @download="handleDownload"
            />
          </div>
          <div class="status-bar">
            <span>{{ t('authz.test.statusMode') }}: {{ modeLabel }}</span>
            <span class="divider">|</span>
            <span>{{ t('authz.test.statusState') }}: {{ stateLabel }}</span>
            <span class="divider">|</span>
            <span>{{ t('authz.test.statusSize') }}: {{ sizeLabel }}</span>
            <span class="divider">|</span>
            <span>{{ t('authz.test.statusDuration') }}: {{ durationLabel }}</span>
            <span v-if="sendError" class="error-text">{{ sendError }}</span>
          </div>
        </div>
      </template>
    </ResizableRepeaterLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import ResizableRepeaterLayout from '@/components/layout/ResizableRepeaterLayout.vue'
import HttpMessageViewer from '@/components/repeater/HttpMessageViewer.vue'
import AuthzBaselineTable from '@/components/authz/AuthzBaselineTable.vue'
import AuthzResultFlatTable from '@/components/authz/AuthzResultFlatTable.vue'
import AuthzTestToolbar from '@/components/authz/AuthzTestToolbar.vue'
import { authzStore } from '@/stores/authz'
import { authzTestStore } from '@/stores/authzTest'
import { snapshotCodeFont } from '@/stores/codeFont'
import { useMessageTransfer } from '@/composables/useMessageTransfer'

const { t } = useI18n()
const { downloadText } = useMessageTransfer()

const fontSettings = ref(snapshotCodeFont())
const viewMode = authzTestStore.viewMode
const draftRequest = authzTestStore.draftRequest
const draftResponse = authzTestStore.draftResponse
const sendError = authzTestStore.sendError

const modeLabel = computed(() => t(`authz.mode.${authzTestStore.runConfig.mode}`))

const stateLabel = computed(() => {
  if (!authzStore.running.value) return t('authz.test.statusIdle')
  const progress = authzStore.progress.value
  return t('authz.test.statusRunning', {
    completed: progress?.completed ?? 0,
    total: progress?.total ?? 0
  })
})

const sizeLabel = computed(() => {
  const response = draftResponse.value
  if (!response) return '--'
  return `${response.responseLength} B`
})

const durationLabel = computed(() => {
  const response = draftResponse.value
  if (!response || !response.duration) return '--'
  return `${response.duration} ms`
})

async function send(): Promise<void> {
  try {
    await authzTestStore.sendFromEditor()
  } catch {
    // 错误已写入 sendError 状态栏展示
  }
}

async function handleDownload(data: { type: string; content: string; filename: string }): Promise<void> {
  await downloadText({ content: data.content, filename: data.filename })
}

onMounted(() => {
  void authzTestStore.ensureLoaded()
})
</script>

<style scoped>
.authz-test-tab {
  @apply h-full min-h-0 w-full;
  outline: none;
}

.editor-side {
  @apply flex h-full min-h-0 flex-col;
}

.editor-body {
  @apply min-h-0 flex-1;
}

.status-bar {
  @apply flex shrink-0 items-center gap-2 border-t border-gray-200 bg-gray-50 px-2 py-1 text-[10px] text-gray-500;
}

.divider {
  @apply text-gray-300;
}

.error-text {
  @apply ml-auto text-red-500;
}
</style>
