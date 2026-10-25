<template>
  <div id="app" class="h-screen">
    <router-view />
  </div>
</template>

<script setup lang="ts">
// 简化版本，移除了可能有问题的StagewiseToolbar
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body, #app {
  height: 100%;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}

.h-screen {
  height: 100vh;
}

.w-full {
  width: 100%;
}

.flex {
  display: flex;
}

.flex-col {
  flex-direction: column;
}

.flex-1 {
  flex: 1;
}
</style>