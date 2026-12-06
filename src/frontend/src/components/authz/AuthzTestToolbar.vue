<!--
  测试页右侧工具条：对标 repeaterManger 主页工具条。
  新建/清空/超时/发送(=跑一次越权，运行中变取消)/保存响应 + 布局切换组（与全局同款）。
-->
<template>
  <div class="test-toolbar">
    <div class="toolbar-left">
      <button class="tool-btn" :title="t('authz.test.newRequest')" @click="authzTestStore.newRequest()">
        <RiAddLine size="14" />
        <span>{{ t('authz.test.newRequest') }}</span>
      </button>
      <button
        class="tool-btn"
        :disabled="!hasDraft"
        :title="t('authz.test.clearEditor')"
        @click="authzTestStore.clearEditor()"
      >
        <RiEraserLine size="14" />
        <span>{{ t('authz.test.clearEditor') }}</span>
      </button>
      <label class="timeout-field">
        <span class="timeout-label">{{ t('authz.test.timeout') }}</span>
        <input
          v-model.number="timeoutSecs"
          class="timeout-input"
          type="number"
          min="1"
          max="120"
        />
      </label>
      <button
        v-if="!running"
        class="tool-btn primary"
        :disabled="!canSend"
        :title="t('authz.test.sendHint')"
        @click="send"
      >
        <RiSendPlaneLine size="14" />
        <span>{{ t('authz.test.send') }}</span>
      </button>
      <button v-else class="tool-btn" @click="cancel">
        <RiCloseLine size="14" />
        <span>{{ t('authz.test.cancel') }}</span>
      </button>
      <span v-if="running && progress" class="progress-text">
        {{ t('authz.run.running', progress) }}
      </span>
    </div>

    <div class="toolbar-right">
      <button
        class="tool-btn"
        :disabled="!hasResponse"
        :title="t('authz.test.saveResponse')"
        @click="saveResponse"
      >
        <RiSaveLine size="14" />
        <span>{{ t('authz.test.saveResponse') }}</span>
      </button>
      <ViewModeToggle
        :model-value="toggleMode"
        :group-label="t('authz.test.layout')"
        @update:model-value="changeLayout"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiCloseLine,
  RiEraserLine,
  RiSaveLine,
  RiSendPlaneLine
} from '@remixicon/vue'

import ViewModeToggle from '@/components/common/ViewModeToggle.vue'
import { apiService } from '@/services/api'
import { authzStore } from '@/stores/authz'
import { authzTestStore, type AuthzViewMode } from '@/stores/authzTest'
import { buildMessageBytes } from '@/components/repeater/composables/messageBytes'

const { t } = useI18n()

const running = authzStore.running
const progress = authzStore.progress
const canSend = authzTestStore.canSend
const timeoutSecs = authzTestStore.requestTimeoutSecs

const hasDraft = computed(() => authzTestStore.draftRequest.value !== null)
const hasResponse = computed(() => authzTestStore.draftResponse.value !== null)

const MODE_TO_TOGGLE = { horizontal: 'left-right', vertical: 'top-bottom', tabs: 'tabs' } as const
const TOGGLE_TO_MODE = { 'left-right': 'horizontal', 'top-bottom': 'vertical', tabs: 'tabs' } as const

const toggleMode = computed(() => MODE_TO_TOGGLE[authzTestStore.viewMode.value])

function changeLayout(mode: 'left-right' | 'top-bottom' | 'tabs'): void {
  authzTestStore.viewMode.value = TOGGLE_TO_MODE[mode] as AuthzViewMode
}

async function send(): Promise<void> {
  try {
    await authzTestStore.sendFromEditor()
  } catch {
    // 错误已写入 authzTestStore.sendError，由状态栏展示
  }
}

async function cancel(): Promise<void> {
  await authzStore.cancelRun()
}

async function saveResponse(): Promise<void> {
  const response = authzTestStore.draftResponse.value
  if (!response) return
  const raw = buildMessageBytes(response, 'response')
  await apiService.saveBinaryFile(raw.bytes, { defaultPath: 'authz-response.txt' })
}
</script>

<style scoped>
.test-toolbar {
  @apply flex shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-2 py-1;
}

.toolbar-left {
  @apply flex min-w-0 items-center gap-1.5;
}

.toolbar-right {
  @apply ml-auto flex items-center gap-2;
}

.tool-btn {
  @apply flex h-6 items-center gap-1 whitespace-nowrap rounded border border-gray-300 bg-white px-2
         text-[11px] text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed
         disabled:opacity-50;
}

.tool-btn.primary {
  @apply border-blue-500 bg-blue-500 text-white hover:bg-blue-600;
}

.timeout-field {
  @apply flex h-6 items-center gap-1 rounded border border-gray-200 px-1.5;
}

.timeout-label {
  @apply whitespace-nowrap text-[11px] text-gray-500;
}

.timeout-input {
  @apply h-5 w-12 border-0 bg-transparent p-0 text-[11px] outline-none;
}

.progress-text {
  @apply whitespace-nowrap text-[11px] text-blue-600;
}
</style>
