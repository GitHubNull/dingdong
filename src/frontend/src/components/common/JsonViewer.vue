<template>
  <div class="json-viewer">
    <div class="json-tree">
      <JsonNode 
        :data="data" 
        :key-name="'root'" 
        :level="0" 
        :is-root="true"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
const JsonNode = defineAsyncComponent(() => import('./JsonNode.vue'))

// Props
defineProps<{
  data: any
}>()
</script>

<style scoped>
.json-viewer {
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 0.875rem;
  line-height: 1.5;
}

.json-tree {
  padding: 1rem;
}
</style>