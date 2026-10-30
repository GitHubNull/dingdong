<template>
  <div class="certificate-settings">
    <div class="settings-section">
      <h4 class="section-title">CA 根证书</h4>

      <div v-if="certInfo" class="cert-info">
        <div class="cert-row">
          <span class="cert-label">证书文件</span>
          <code class="cert-value break-all">{{ certInfo.path }}</code>
        </div>
        <div class="cert-row">
          <span class="cert-label">颁发者</span>
          <span class="cert-value">{{ certInfo.subject || '-' }}</span>
        </div>
        <div class="cert-row">
          <span class="cert-label">有效期至</span>
          <span class="cert-value">{{ certInfo.not_after || '-' }}</span>
        </div>
        <div class="cert-row">
          <span class="cert-label">SHA-256 指纹</span>
          <code class="cert-value break-all text-xs">{{ certInfo.sha256 || '-' }}</code>
        </div>
      </div>
      <p v-else class="text-gray-600 text-sm mb-3">正在加载证书信息...</p>

      <div class="flex items-center gap-3">
        <button class="action-btn primary" @click="downloadCert">浏览器下载证书</button>
        <button class="action-btn" :disabled="installing" @click="installCert">
          {{ installing ? '安装中...' : '安装到系统信任存储' }}
        </button>
      </div>

      <div class="cert-tips">
        <p>1. 先启动代理（端口 8888），并将浏览器配置为走 127.0.0.1:8888；</p>
        <p>2. 「浏览器下载证书」会用系统浏览器打开 <code>http://dingdong/</code> 并下载 CA 证书（Burp 同款方式，仅支持 http://）；若该地址无法打开，直接在浏览器访问 <code>http://127.0.0.1:8888/</code>，点击页面中的下载按钮；</p>
        <p>3. <b>Linux 请勿双击 .crt 安装</b>：双击只会打开证书查看器，其「导入」不进系统信任存储。请直接点下方「安装到系统信任存储」一键安装（会弹出系统授权框）；</p>
        <p>4. Firefox 不走系统证书库，需在浏览器「设置 → 隐私与安全 → 证书」中手动导入。</p>
      </div>

      <div v-if="installResult" class="install-result">
        <p :class="installResult.success ? 'text-green-600' : 'text-red-600'">
          {{ installResult.message }}
        </p>
        <pre class="install-details">{{ installResult.details }}</pre>
      </div>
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
    <GToast />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { apiService } from '../../services/api/ipcApiService'
import { toast } from '../../composables/useToast'
import GToast from '../ui/feedback/GToast.vue'
import ConfirmDialog from '../common/ConfirmDialog.vue'

// 父组件通过 v-model 传入设置对象，本页不用，且避免落到根 DOM 上
defineOptions({ inheritAttrs: false })

interface CertInfo {
  exists: boolean
  path: string
  subject: string
  sha256: string
  not_after: string
}

interface InstallResult {
  success: boolean
  message: string
  details: string
}

const certInfo = ref<CertInfo | null>(null)
const installing = ref(false)
const showConfirm = ref(false)
const installResult = ref<InstallResult | null>(null)

async function loadCertInfo() {
  try {
    certInfo.value = await apiService.getCACertificateInfo()
  } catch (error) {
    toast.error(`加载证书信息失败: ${error instanceof Error ? error.message : String(error)}`)
  }
}

async function downloadCert() {
  try {
    await apiService.openUrl('http://dingdong/')
  } catch (error) {
    toast.error(`打开证书下载页失败: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function installCert() {
  // 用组件内确认框替代原生 confirm()（WebKitGTK 下原生对话框可能不显示且吞掉点击）
  showConfirm.value = true
}

async function onConfirmInstall() {
  showConfirm.value = false
  installing.value = true
  installResult.value = null
  try {
    const result: InstallResult = await apiService.installCACertificate()
    installResult.value = result
    if (result.success) {
      toast.success(result.message)
    } else {
      toast.warning(result.message)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    installResult.value = { success: false, message: '安装失败', details: message }
    toast.error(`安装失败: ${message}`)
  } finally {
    installing.value = false
  }
}

onMounted(loadCertInfo)
</script>

<style scoped>
.settings-section {
  @apply bg-white rounded-lg border border-gray-200 p-4;
}
.section-title {
  @apply text-sm font-medium text-gray-900 mb-3;
}
.cert-info {
  @apply space-y-1.5 text-sm text-gray-700 bg-gray-50 rounded p-3 mb-4;
}
.cert-row {
  @apply flex items-start gap-2;
}
.cert-label {
  @apply text-gray-500 shrink-0 w-24;
}
.cert-value {
  @apply text-gray-800;
}
.action-btn {
  @apply px-3 py-1 text-xs text-gray-600 bg-white border border-gray-200 rounded
         hover:text-gray-900 hover:border-gray-300 transition-colors;
}
.action-btn.primary {
  @apply bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700;
}
.action-btn:disabled {
  @apply opacity-50 cursor-not-allowed;
}
.cert-tips {
  @apply mt-4 text-xs text-gray-500 space-y-1;
}
.install-result {
  @apply mt-4 text-sm border rounded p-3;
}
.install-details {
  @apply whitespace-pre-wrap text-xs text-gray-600 mt-1;
}
</style>
