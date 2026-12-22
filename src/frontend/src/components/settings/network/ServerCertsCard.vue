<template>
  <section class="card">
    <header class="card-title">
      {{ t('settings.network.tls.serverCerts.title') }}
      <button class="icon-btn-sm ml-2" :disabled="loading" @click="load">
        {{ t('settings.network.common.refresh') }}
      </button>
    </header>
    <p class="card-hint">{{ t('settings.network.tls.serverCerts.hint') }}</p>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th>{{ t('settings.network.tls.serverCerts.host') }}</th>
            <th>{{ t('settings.network.tls.serverCerts.name') }}</th>
            <th>{{ t('settings.network.tls.serverCerts.issuer') }}</th>
            <th>{{ t('settings.network.tls.serverCerts.firstSeen') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="certs.length === 0">
            <td class="empty-cell" colspan="4">
              <GEmpty size="small" :description="t('settings.network.tls.serverCerts.empty')" />
            </td>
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
import { useI18n } from 'vue-i18n'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { SeenCertDetail, SeenCertSummary } from '@/services/api/networkTypes'
import CertificateDetailModal from './CertificateDetailModal.vue'

const { t } = useI18n()
const certs = ref<SeenCertSummary[]>([])
const loading = ref(false)
const detailVisible = ref(false)
const detail = ref<SeenCertDetail | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    certs.value = await ipcApiService.getSeenServerCertificates()
  } catch (error) {
    toast.error(t('settings.network.common.promptCertLoadFailed', {
      message: error instanceof Error ? error.message : String(error)
    }))
  } finally {
    loading.value = false
  }
}

async function openDetail(id: string): Promise<void> {
  try {
    detail.value = await ipcApiService.getSeenServerCertificate(id)
    detailVisible.value = true
  } catch (error) {
    toast.error(t('settings.network.common.promptCertDetailFailed', {
      message: error instanceof Error ? error.message : String(error)
    }))
  }
}

onMounted(() => {
  void load()
})
</script>

<style scoped src="./networkCards.css"></style>
