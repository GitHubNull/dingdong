<template>
  <section class="install-card">
    <div class="install-heading">
      <div class="install-icon">
        <RiShieldCheckLine size="22" />
      </div>
      <div>
        <h3>浏览器信任配置</h3>
        <p>下载根 CA，或安装到本机信任存储。</p>
      </div>
      <GBadge :variant="certReady ? 'success' : 'warning'" size="sm">
        {{ certReady ? 'CA 已就绪' : '等待 CA' }}
      </GBadge>
    </div>

    <ol class="trust-steps">
      <li>
        <span class="step-number" :class="{ ready: certReady }">
          <RiCheckLine v-if="certReady" size="13" />
          <span v-else>1</span>
        </span>
        <div>
          <h4>根 CA 已就绪</h4>
          <p>{{ certReady ? '本机存在可用的 Dingdong 根证书' : '正在等待本机根证书信息' }}</p>
        </div>
      </li>
      <li>
        <span class="step-number">2</span>
        <div>
          <h4>配置信任存储</h4>
          <p>一键安装需要系统授权，也可按下方指南手动导入</p>
        </div>
      </li>
      <li>
        <span class="step-number">3</span>
        <div>
          <h4>重启浏览器</h4>
          <p>完全退出并重新打开浏览器后访问授权测试目标</p>
        </div>
      </li>
    </ol>

    <div class="install-actions">
      <GButton
        variant="primary"
        size="md"
        :disabled="!certReady"
        :loading="installing"
        @click="emit('install')"
      >
        <template #icon><RiShieldLine size="16" /></template>
        {{ installing ? '正在安装…' : '安装到信任存储' }}
      </GButton>
      <GButton variant="secondary" size="md" :disabled="!certReady" @click="emit('download')">
        <template #icon><RiDownloadLine size="16" /></template>
        浏览器下载 CA
      </GButton>
    </div>

    <div class="install-notes">
      <p><RiInformationLine size="14" /> 下载页需先启动代理并配置浏览器代理；也可访问本机监听地址。</p>
      <p><RiErrorWarningLine size="14" /> Linux 使用 NSS 用户库；Firefox 需在浏览器中单独导入。</p>
    </div>

    <div v-if="installResult" class="install-result" :class="installResult.success ? 'success' : 'failed'">
      <div class="result-title">
        <RiCheckboxCircleLine v-if="installResult.success" size="17" />
        <RiErrorWarningLine v-else size="17" />
        <div>
          <strong>{{ installResult.success ? '本次安装完成' : '本次安装未完全成功' }}</strong>
          <p>{{ installResult.message }}</p>
        </div>
      </div>
      <pre v-if="installResult.details">{{ installResult.details }}</pre>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  RiShieldCheckLine, RiShieldLine, RiCheckLine, RiDownloadLine,
  RiInformationLine, RiErrorWarningLine, RiCheckboxCircleLine
} from '@remixicon/vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GBadge from '@/components/ui/display/GBadge.vue'
import type { InstallResult } from './certificateTypes'

defineProps<{
  certReady: boolean
  installing: boolean
  installResult: InstallResult | null
}>()

const emit = defineEmits<{
  install: []
  download: []
}>()
</script>

<style scoped>
.install-card {
  @apply flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm;
}

.install-heading {
  @apply flex items-center gap-3 border-b border-slate-100 pb-4;
}

.install-heading > div:nth-child(2) {
  @apply min-w-0 flex-1;
}

.install-icon {
  @apply flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-4 ring-emerald-50/50;
}

.install-heading h3 {
  @apply text-sm font-semibold text-slate-800;
}

.install-heading p {
  @apply mt-1 text-xs text-slate-500;
}

.trust-steps {
  @apply my-5 space-y-4;
}

.trust-steps li {
  @apply relative flex gap-3;
}

.trust-steps li:not(:last-child)::after {
  content: '';
  @apply absolute bottom-[-16px] left-[13px] top-7 w-px bg-slate-200;
}

.step-number {
  @apply z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-500;
}

.step-number.ready {
  @apply border-emerald-200 bg-emerald-50 text-emerald-600;
}

.trust-steps h4 {
  @apply pt-0.5 text-xs font-semibold text-slate-700;
}

.trust-steps p {
  @apply mt-1 text-[11px] leading-4 text-slate-400;
}

.install-actions {
  @apply grid grid-cols-1 gap-2 sm:grid-cols-2;
}

.install-actions :deep(button) {
  @apply w-full justify-center;
}

.install-notes {
  @apply mt-4 space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3;
}

.install-notes p {
  @apply flex items-start gap-2 text-[11px] leading-4 text-slate-500;
}

.install-notes svg {
  @apply mt-0.5 shrink-0 text-slate-400;
}

.install-result {
  @apply mt-4 rounded-lg border p-3;
}

.install-result.success {
  @apply border-emerald-200 bg-emerald-50;
}

.install-result.failed {
  @apply border-amber-200 bg-amber-50;
}

.result-title {
  @apply flex items-start gap-2 text-emerald-600;
}

.failed .result-title {
  @apply text-amber-600;
}

.result-title strong {
  @apply text-xs font-semibold;
}

.result-title p {
  @apply mt-1 text-[11px] leading-4 text-slate-600;
}

.install-result pre {
  @apply mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-all rounded bg-white/70 p-2 font-mono text-[10px] leading-4 text-slate-500;
}
</style>
