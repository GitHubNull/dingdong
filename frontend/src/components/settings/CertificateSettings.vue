<template>
  <div class="certificate-settings">
    <header class="certificate-header">
      <div>
        <div class="title-line">
          <span class="section-index">SECURITY / CERTIFICATES</span>
          <h2>证书</h2>
          <GBadge :variant="certReady ? 'success' : 'warning'" size="sm">
            <span class="status-dot"></span>
            {{ certReady ? '根 CA 已就绪' : '根 CA 未就绪' }}
          </GBadge>
        </div>
        <p>本机根 CA 与浏览器信任配置 · 仅对已授权的测试目标使用</p>
      </div>
      <GButton
        variant="toolbar"
        size="sm"
        :disabled="!certInfo?.sha256"
        @click="copyFingerprint"
      >
        <template #icon><RiFileCopyLine size="14" /></template>
        复制 SHA-256
      </GButton>
    </header>

    <div class="certificate-grid">
      <CertificateOverviewCard
        :cert-info="certInfo"
        :loading="loading"
        :load-error="loadError"
        @retry="loadCertInfo"
      />
      <CertificateInstallCard
        :cert-ready="certReady"
        :installing="installing"
        :install-result="installResult"
        @download="downloadCert"
        @install="installCert"
      />
    </div>

    <CertificateTrustGuide @copy="copyGuideCommand" />

    <div class="security-note">
      <RiShieldCheckLine size="14" />
      仅将根 CA 用于已获授权的测试环境；测试结束后可按平台指南移除不再需要的信任配置。
    </div>

    <ConfirmDialog
      v-if="showConfirm"
      title="安装 CA 根证书"
      message="将把叮咚 CA 根证书安装到系统信任存储（Chrome/Edge 需导入 NSS 库），是否继续？"
      type="warning"
      confirm-text="继续安装"
      @confirm="onConfirmInstall"
      @cancel="showConfirm = false"
    />
  </div>
</template>

<script setup lang="ts">
import { RiFileCopyLine, RiShieldCheckLine } from '@remixicon/vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GBadge from '@/components/ui/display/GBadge.vue'
import ConfirmDialog from '../common/ConfirmDialog.vue'
import CertificateOverviewCard from './certificate/CertificateOverviewCard.vue'
import CertificateInstallCard from './certificate/CertificateInstallCard.vue'
import CertificateTrustGuide from './certificate/CertificateTrustGuide.vue'
import { useCertificateSettings } from './certificate/useCertificateSettings'

defineOptions({ inheritAttrs: false })

const {
  certInfo,
  certReady,
  loading,
  loadError,
  installing,
  showConfirm,
  installResult,
  loadCertInfo,
  downloadCert,
  installCert,
  onConfirmInstall,
  copyText
} = useCertificateSettings()

const copyFingerprint = () => {
  void copyText(certInfo.value?.sha256 || '', 'SHA-256 指纹')
}
const copyGuideCommand = (command: string) => {
  void copyText(command, '指南命令')
}
</script>

<style scoped>
.certificate-settings {
  @apply mx-auto w-full max-w-[1440px] space-y-4;
}

.certificate-header {
  @apply flex flex-col gap-3 px-1 sm:flex-row sm:items-center sm:justify-between;
}

.title-line {
  @apply flex flex-wrap items-center gap-2.5;
}

.section-index {
  @apply mr-1 text-[10px] font-semibold tracking-[0.16em] text-slate-400;
}

.certificate-header h2 {
  @apply text-xl font-semibold tracking-tight text-slate-900;
}

.certificate-header p {
  @apply mt-1.5 text-xs text-slate-500;
}

.status-dot {
  @apply mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current;
}

.certificate-grid {
  @apply grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)];
}

.security-note {
  @apply flex items-center justify-center gap-2 px-2 text-[11px] text-slate-400;
}
</style>
