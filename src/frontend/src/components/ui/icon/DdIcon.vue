<script setup lang="ts">
import { computed } from 'vue'
import { DD_ICON_INNER, DD_ICON_SOLID_INNER, type DdIconName } from './ddIconRegistry'

const props = withDefaults(
  defineProps<{
    name: DdIconName
    size?: number | string
    /** line=线性（默认，RemixIcon 兼容）；solid=实心剪影 */
    variant?: 'line' | 'solid'
  }>(),
  { size: 24, variant: 'line' }
)

const inner = computed(
  () =>
    (props.variant === 'solid' ? DD_ICON_SOLID_INNER[props.name] : DD_ICON_INNER[props.name]) ?? ''
)
</script>

<template>
  <svg
    v-if="variant === 'solid'"
    class="dd-icon dd-icon--solid"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="currentColor"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    v-html="inner"
  />
  <svg
    v-else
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

/* 线性版品牌点缀段（琥珀），源文件中以 class="dd-accent" 标记 */
.dd-icon:not(.dd-icon--solid) :deep(.dd-accent) {
  stroke: rgb(var(--c-amber-500));
}

/* 实心版点缀段为填充色块 */
.dd-icon--solid :deep(.dd-accent) {
  fill: rgb(var(--c-amber-500));
  stroke: none;
}
</style>
