<template>
  <div class="main-view h-screen">
    <BorderLayoutMain />
    <GToast />
  </div>
</template>

<script setup lang="ts">
import BorderLayoutMain from '@/components/layout/BorderLayoutMain.vue'
import GToast from '@/components/ui/feedback/GToast.vue'
</script>

<style scoped>
.main-view {
  background-color: #f8f9fa;
}
</style>