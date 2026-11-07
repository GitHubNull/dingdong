<template>
  <div class="plugin-toolbar">
    <GButton size="sm" variant="primary" title="从目录（选择 plugin.json）或单个 .go 文件导入" @click="emit('add')">
      添加插件
    </GButton>
    <GButton
      size="sm"
      variant="secondary"
      :disabled="!selectedId"
      title="重新编译并重启插件进程"
      @click="emit('reload', selectedId)"
    >
      重载
    </GButton>
    <GButton
      size="sm"
      variant="danger"
      :disabled="!selectedId"
      @click="confirmVisible = true"
    >
      移除
    </GButton>
    <span class="toolbar-hint">级别越小越先执行；相邻插件在钩子里能看到彼此的名称/版本/级别</span>
    <GConfirm
      v-model="confirmVisible"
      title="移除插件"
      content="移除后插件文件与配置将从数据目录删除，确定继续吗？"
      confirm-text="移除"
      confirm-button-type="danger"
      @confirm="handleRemove"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import { GButton } from '@/components/ui/basic'
import { GConfirm } from '@/components/ui/feedback'

const props = defineProps<{ selectedId: string }>()

const emit = defineEmits<{
  add: []
  reload: [id: string]
  remove: [id: string]
}>()

const confirmVisible = ref(false)

function handleRemove() {
  emit('remove', props.selectedId)
}
</script>

<style scoped>
.plugin-toolbar {
  @apply flex items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2;
}

.toolbar-hint {
  @apply ml-2 text-xs text-gray-400;
}
</style>
