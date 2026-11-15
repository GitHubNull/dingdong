<script setup lang="ts">
import { computed } from 'vue'
import { DD_ICON_INNER, type DdIconName } from './ddIconRegistry'

const props = withDefaults(
  defineProps<{
    name: DdIconName
    size?: number | string
  }>(),
  { size: 24 }
)

const inner = computed(() => DD_ICON_INNER[props.name] ?? '')
</script>

<template>
  <svg
    class="dd-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    v-html="inner"
  />
</template>

<style scoped>
.dd-icon {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}

/* 品牌点缀段（琥珀），源文件中以 class="dd-accent" 标记 */
.dd-icon :deep(.dd-accent) {
  stroke: #f59e0b;
}
</style>
