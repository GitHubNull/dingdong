<template>
  <span class="shortcut-hint">
    <span>{{ label }}</span>
    <kbd v-if="keys" class="shortcut-hint__kbd">{{ keys }}</kbd>
  </span>
</template>

<script setup lang="ts">
defineProps<{
  label: string
  keys?: string
}>()
</script>

<style scoped>
.shortcut-hint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.shortcut-hint__kbd {
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.4;
  padding: 0 4px;
  border: 1px solid rgb(255 255 255 / 0.35);
  border-radius: 3px;
  color: rgb(255 255 255 / 0.92);
  white-space: nowrap;
}
</style>
