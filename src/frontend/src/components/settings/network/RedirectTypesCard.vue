<template>
  <section class="card">
    <header class="card-title">允许的重定向类型</header>
    <p class="card-hint">控制配置为跟随重定向的场景（重放器、入侵器）识别哪些重定向类型。</p>
    <div class="flex flex-col gap-1.5">
      <GCheckbox v-model="redirects.status3xxLocation" label="带 Location 头的 3xx 状态码" />
      <GCheckbox v-model="redirects.refreshHeader" label="Refresh 响应头" />
      <GCheckbox v-model="redirects.metaRefresh" label="HTML meta refresh 标签" />
      <GCheckbox
        v-model="redirects.javascriptDriven"
        label="JavaScript 驱动（location.href / replace）"
      />
      <GCheckbox v-model="redirects.anyStatusLocation" label="任意状态码 + Location 头" />
    </div>
  </section>
</template>

<script setup lang="ts">
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import type { HttpSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const section = injectNetworkSection<HttpSection>()
const redirects = section.redirects
</script>

<style scoped src="./networkCards.css"></style>
