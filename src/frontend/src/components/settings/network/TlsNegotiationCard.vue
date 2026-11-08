<template>
  <section class="card">
    <header class="card-title">TLS 协商</header>
    <p class="card-hint">
      控制出站连接（代理上游与重放）的 TLS 协议与加密套件协商。错误配置可能中断出站 TLS 连接。
    </p>

    <div class="field">
      <label class="field-label">TLS 信任（TLS Trust）</label>
      <GCheckbox
        v-model="tls.verifyUpstreamTls"
        label="验证上游 TLS 证书（Verify upstream TLS）"
      />
      <p v-if="!tls.verifyUpstreamTls" class="field-hint text-amber-600">
        关闭时接受任意上游证书（含自签/过期/域名不匹配），与 Burp 默认一致；仅在授权测试目标上使用。
      </p>
      <p v-else class="field-hint">
        启用后按系统根证书严格验证；如需追加私有 CA，可设置 DINGDONG_UPSTREAM_CA 环境变量指定 PEM。
      </p>
    </div>

    <div class="indent">
      <div class="flex flex-col gap-1.5">
        <GRadio
          v-model="tls.negotiation"
          value="allSupported"
          name="tls-negotiation"
          label="使用全部支持的协议与加密套件"
        />
        <GRadio
          v-model="tls.negotiation"
          value="defaults"
          name="tls-negotiation"
          label="使用默认协议与加密套件"
        />
        <GRadio
          v-model="tls.negotiation"
          value="custom"
          name="tls-negotiation"
          label="使用自定义协议与加密套件"
        />
      </div>

      <div v-if="tls.negotiation === 'custom'" class="indent">
        <div class="flex items-center gap-6">
          <GCheckbox v-model="tls.custom.enableTls12" label="TLS 1.2" />
          <GCheckbox v-model="tls.custom.enableTls13" label="TLS 1.3" />
          <span class="field-hint">TLS 1.0/1.1 与弱套件不在 rustls 支持范围内</span>
        </div>
        <div class="field">
          <label class="field-label">TLS 1.3 加密套件（留空 = 使用全部）</label>
          <div class="suite-grid">
            <GCheckbox
              v-for="name in tls13Suites"
              :key="name"
              :model-value="tls.custom.cipherSuites.includes(name)"
              :label="name"
              :disabled="!tls.custom.enableTls13"
              @update:model-value="(checked: boolean) => toggleSuite(name, checked)"
            />
          </div>
        </div>
        <div class="field">
          <label class="field-label">TLS 1.2 加密套件（留空 = 使用全部）</label>
          <div class="suite-grid">
            <GCheckbox
              v-for="name in tls12Suites"
              :key="name"
              :model-value="tls.custom.cipherSuites.includes(name)"
              :label="name"
              :disabled="!tls.custom.enableTls12"
              @update:model-value="(checked: boolean) => toggleSuite(name, checked)"
            />
          </div>
        </div>
      </div>
    </div>

    <div class="indent">
      <label class="field-label">TLS 协商兼容选项（Negotiation Workarounds）</label>
      <GCheckbox
        :model-value="false"
        disabled
        label="允许不安全的 TLS 重协商（Allow unsafe renegotiation）"
      />
      <p class="field-hint">
        rustls 不支持 TLS 重协商，此项恒为关闭（登记为平台已知限制）。
      </p>
      <GCheckbox
        v-model="tls.disableSessionResume"
        label="禁用 TLS 会话恢复（Disable TLS session resume）"
      />
    </div>

    <div class="indent">
      <GCheckbox v-model="tls.disableSni" label="禁用 SNI 扩展（Disable SNI extension）" />
      <p class="field-hint">
        部分老旧服务器拒绝 SNI 扩展；关闭后出站 TLS 不再发送 server_name。
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GRadio from '@/components/ui/basic/GRadio.vue'
import { TLS12_SUITE_NAMES, TLS13_SUITE_NAMES, type TlsSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const tls = injectNetworkSection<TlsSection>()

const tls13Suites = TLS13_SUITE_NAMES
const tls12Suites = TLS12_SUITE_NAMES

function toggleSuite(name: string, checked: unknown): void {
  const suites = tls.custom.cipherSuites
  const enabled = Boolean(checked)
  const index = suites.indexOf(name)
  if (enabled && index === -1) suites.push(name)
  if (!enabled && index >= 0) suites.splice(index, 1)
}
</script>

<style scoped src="./networkCards.css"></style>
<style scoped>
.suite-grid {
  @apply grid grid-cols-2 gap-1 mt-1;
}
</style>
