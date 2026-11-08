<template>
  <section class="card">
    <header class="card-title">HTTP/1 与 HTTP/2</header>
    <p class="card-hint">控制出站连接的协议行为（代理上游与重放）。</p>
    <div class="flex flex-col gap-1.5">
      <GCheckbox
        v-model="section.http1.useKeepAlive"
        label="服务器支持时对 HTTP/1 使用 keep-alive（关闭 = 每个请求新建连接）"
      />
      <GCheckbox
        v-model="section.http2.prefer"
        label="服务器支持时默认使用 HTTP/2（关闭 = 强制 HTTP/1.1）"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import type { HttpSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const section = injectNetworkSection<HttpSection>()
</script>

<style scoped src="./networkCards.css"></style>
