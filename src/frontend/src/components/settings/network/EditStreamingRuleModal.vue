<template>
  <GModal
    :model-value="visible"
    :title="title"
    :closable="true"
    @update:model-value="emitClose"
    @close="emitClose"
  >
    <div class="form-body">
      <div class="field">
        <GCheckbox v-model="draft.enabled" label="启用该规则" />
      </div>
      <div class="field">
        <label class="field-label">URL 前缀（以 http:// 或 https:// 开头）</label>
        <GInput v-model="draft.prefix" size="sm" placeholder="如 https://example.com/events" />
      </div>
      <div class="field">
        <GCheckbox v-model="draft.includeSubdomains" label="包含子域" />
      </div>
    </div>
    <template #footer>
      <div class="modal-footer">
        <GButton size="sm" @click="emitClose">取消</GButton>
        <GButton size="sm" variant="primary" @click="emitConfirm">确定</GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import type { StreamingRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: StreamingRule }>()
const emit = defineEmits<{ 'update:visible': [value: boolean]; confirm: [rule: StreamingRule] }>()

const title = computed(() => (props.initial.prefix ? '编辑流式响应 URL 规则' : '添加流式响应 URL 规则'))
const draft = reactive<StreamingRule>(clone(props.initial))

watch(
  () => props.visible,
  (visible) => {
    if (visible) Object.assign(draft, clone(props.initial))
  }
)

function clone(source: StreamingRule): StreamingRule {
  return JSON.parse(JSON.stringify(source)) as StreamingRule
}

function emitClose(): void {
  emit('update:visible', false)
}

function emitConfirm(): void {
  emit('confirm', clone(draft))
}
</script>

<style scoped>
.form-body {
  @apply flex flex-col gap-3 py-1;
}
.modal-footer {
  @apply flex justify-end gap-2;
}
</style>
