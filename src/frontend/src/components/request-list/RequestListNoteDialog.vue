<template>
  <GConfirm
    :model-value="show"
    :title="t('request.note.title')"
    type="info"
    :confirm-text="t('common.save')"
    :cancel-text="t('common.cancel')"
    @update:model-value="emit('update:show', $event)"
    @confirm="emit('confirm')"
  >
    <div class="note-editing-content">
      <!-- 请求信息展示区域 -->
      <div class="request-info-section mb-4 p-3 bg-gradient-to-r from-amber-50 to-orange-50 rounded-lg border border-amber-200">
        <div class="flex items-center gap-2 mb-2">
          <DdInfo size="16" />
          <span class="text-sm font-medium text-gray-700">{{ t('request.note.targetRequest') }}</span>
        </div>
        <div class="flex items-center gap-2 text-sm">
          <span class="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-amber-100 text-amber-800">
            {{ request?.method }}
          </span>
          <span class="text-gray-600">{{ request?.host }}{{ request?.url }}</span>
        </div>
      </div>

      <!-- 备注输入区域 -->
      <div class="note-input-section mb-4">
        <div class="flex items-center gap-2 mb-3">
          <DdEdit size="16" />
          <span class="text-sm font-medium text-gray-700">{{ t('request.note.addNote') }}</span>
        </div>
        <div class="note-input-wrapper">
          <GInput
            :model-value="noteText"
            type="text"
            :placeholder="t('request.note.placeholder')"
            :clearable="true"
            @update:model-value="emit('update:note-text', $event)"
            @keyup.enter="emit('confirm')"
          />
        </div>
      </div>

      <!-- 备注预览 -->
      <div class="current-note p-3 bg-gray-50 rounded-lg border" v-if="noteText">
        <div class="flex items-start gap-2">
          <DdEdit size="16" />
          <div class="flex-1">
            <span class="text-sm font-medium text-gray-700">{{ t('request.note.preview') }}</span>
            <div class="note-preview-box mt-2 p-2 bg-white rounded border">
              <div class="flex items-start gap-2">
                <DdEdit size="14" />
                <p class="text-sm text-gray-600 flex-1">{{ noteText }}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 提示信息 -->
      <div class="help-text mt-3 p-2 bg-green-50 rounded border border-green-200">
        <div class="flex items-start gap-2">
          <DdInfo size="16" />
          <div class="text-xs text-green-600">
            <p>{{ t('request.note.help1') }}</p>
            <p>{{ t('request.note.help2') }}</p>
          </div>
        </div>
      </div>
    </div>
  </GConfirm>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdEdit, DdInfo } from '@/components/ui/icon/ddCompatIcons'
import type { RequestItem } from '@/services/api'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'

interface Props {
  show: boolean
  request: RequestItem | null
  noteText: string
}

defineProps<Props>()

const { t } = useI18n()

const emit = defineEmits<{
  'update:show': [show: boolean]
  'update:note-text': [noteText: string]
  confirm: []
}>()
</script>

<style scoped src="./RequestListNoteDialog.styles.css"></style>
