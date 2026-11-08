<template>
  <section class="card">
    <header class="card-title">
      服务器 TLS 证书
      <button class="icon-btn-sm ml-2" :disabled="loading" @click="load">刷新</button>
    </header>
    <p class="card-hint">
      这里列出从 Web 服务器收到的唯一 TLS 证书（按叶证书指纹去重，最多 500 条）；双击条目查看完整详情。
    </p>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th>Host</th>
            <th>名称</th>
            <th>颁发者</th>
            <th>首次出现</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="certs.length === 0">
            <td class="empty-cell" colspan="4">尚未观测到服务器证书（经代理访问 HTTPS 后出现）</td>
          </tr>
          <tr
            v-for="cert in certs"
            :key="cert.id"
            class="cursor-pointer"
            @dblclick="openDetail(cert.id)"
          >
            <td>{{ cert.host }}</td>
            <td>{{ cert.name }}</td>
            <td>{{ cert.issuer }}</td>
            <td>{{ cert.firstSeen }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <CertificateDetailModal
      v-model:visible="detailVisible"
      :detail="detail"
      @closed="detail = null"
    />
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { SeenCertDetail, SeenCertSummary } from '@/services/api/networkTypes'
import CertificateDetailModal from './CertificateDetailModal.vue'

const certs = ref<SeenCertSummary[]>([])
const loading = ref(false)
const detailVisible = ref(false)
const detail = ref<SeenCertDetail | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    certs.value = await ipcApiService.getSeenServerCertificates()
  } catch (error) {
    toast.error(`加载服务器证书失败：${error instanceof Error ? error.message : String(error)}`)
  } finally {
    loading.value = false
  }
}

async function openDetail(id: string): Promise<void> {
  try {
    detail.value = await ipcApiService.getSeenServerCertificate(id)
    detailVisible.value = true
  } catch (error) {
    toast.error(`加载证书详情失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

onMounted(() => {
  void load()
})
</script>

<style scoped src="./networkCards.css"></style>
