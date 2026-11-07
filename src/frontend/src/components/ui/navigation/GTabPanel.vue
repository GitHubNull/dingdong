<template>
  <div v-show="visible" class="g-tab-panel">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  name: string
  activeTab?: string
}

const props = defineProps<Props>()

const visible = computed(() => props.activeTab === props.name)
</script>

<style scoped>
.g-tab-panel {
  height: 100%;
  overflow: auto;
}
</style>