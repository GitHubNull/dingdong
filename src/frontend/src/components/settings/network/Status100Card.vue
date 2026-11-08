<template>
  <section class="card">
    <header class="card-title">状态码 100 处理</header>
    <p class="card-hint">控制代理与重放如何对待 HTTP 100 Continue 中间响应与 Expect 请求头。</p>
    <div class="flex flex-col gap-1.5">
      <GCheckbox
        v-model="status100.understand"
        label="理解 100 Continue 响应（按协议正确中转中间响应）"
      />
      <GCheckbox
        v-model="status100.removeExpectHeader"
        label="移除发送给上游的 100 Continue 请求头（剥除 Expect）"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import type { HttpSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const section = injectNetworkSection<HttpSection>()
const status100 = section.status100
</script>

<style scoped src="./networkCards.css"></style>
