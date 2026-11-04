<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">Redirections（重定向处理）</h4>
    <p class="intr-section-desc">控制攻击请求跟随 3xx 重定向的策略。</p>
    <label v-for="option in POLICY_OPTIONS" :key="option.value" class="intr-field-label">
      <input
        type="radio"
        name="intr-redirect-policy"
        :value="option.value"
        :checked="redirects.policy === option.value"
        :disabled="running"
        @change="selectPolicy(option.value)"
      />
      {{ option.label }}
    </label>
    <label class="intr-field-label" :class="{ 'opacity-50': redirects.policy === 'never' }">
      <input
        type="checkbox"
        :checked="redirects.processCookies"
        :disabled="running || redirects.policy === 'never'"
        @change="toggleProcessCookies"
      />
      Process cookies in redirections（占位：v1.13 依赖请求头显式 Cookie，不自动处理重定向
      Set-Cookie）
    </label>
  </section>
</template>

<script setup lang="ts">
import type { RedirectPolicy, RedirectsConfig } from '@/services/api'
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

defineProps<{ running: boolean }>()

const POLICY_OPTIONS: { value: RedirectPolicy; label: string }[] = [
  { value: 'never', label: 'Never（不重定向，保留 3xx 状态码）' },
  { value: 'onSite', label: 'On-site only（仅同站点重定向）' },
  { value: 'inScope', label: 'In-scope only（仅目标域内重定向）' },
  { value: 'always', label: 'Always（总是跟随重定向）' }
]

const settings = useIntruderSettings()
const redirects = settings.redirects

function selectPolicy(policy: RedirectPolicy) {
  redirects.value = { ...redirects.value, policy }
}

function toggleProcessCookies(event: Event) {
  redirects.value = {
    ...redirects.value,
    processCookies: (event.target as HTMLInputElement).checked
  } as RedirectsConfig
}
</script>

<style src="./intruder-settings.css"></style>
