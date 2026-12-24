<template>
  <section class="certificate-card overview-card">
    <div class="card-topline">
      <div class="ca-identity">
        <div class="ca-mark">
          <DdCertificate size="24" />
        </div>
        <div>
          <h3>Dingdong Local CA</h3>
          <p>{{ t('settings.certOverview.caSubtitle') }}</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <span class="builtin-label">{{ t('settings.certOverview.builtinBadge') }}</span>
        <span class="root-label">{{ t('settings.certOverview.rootLabel') }}</span>
      </div>
    </div>

    <div class="document-heading">
      <h4>{{ t('settings.certOverview.docTitle') }}</h4>
      <p>{{ t('settings.certOverview.docDesc') }}</p>
    </div>

    <div v-if="loading" class="document-loading">
      <span class="loading-spinner"></span>
      {{ t('settings.certOverview.loading') }}
    </div>

    <div v-else-if="loadError" class="document-message error-message">
      <DdWarning size="22" />
      <p>{{ t('settings.certOverview.readFailed') }}</p>
      <span>{{ loadError }}</span>
      <GButton variant="secondary" size="sm" @click="emit('retry')">{{ t('settings.certOverview.reload') }}</GButton>
    </div>

    <div v-else-if="!certInfo?.exists" class="document-message">
      <DdFileWarning size="22" />
      <p>{{ t('settings.certOverview.notReady') }}</p>
      <span>{{ t('settings.certOverview.notReadyDesc') }}</span>
      <GButton variant="secondary" size="sm" @click="emit('retry')">{{ t('settings.certOverview.recheck') }}</GButton>
    </div>

    <dl v-else class="certificate-fields">
      <div class="field-block">
        <dt>{{ t('settings.certOverview.subject') }}</dt>
        <dd>{{ certInfo.subject || '-' }}</dd>
      </div>
      <div class="field-block">
        <dt>{{ t('settings.certOverview.validUntil') }}</dt>
        <dd>{{ formattedNotAfter }}</dd>
      </div>
      <div class="field-block field-wide">
        <dt>{{ t('settings.certOverview.certPath') }}</dt>
        <dd class="mono-value">{{ certInfo.path || '-' }}</dd>
      </div>
      <div class="field-block field-wide fingerprint-field">
        <dt>{{ t('settings.certOverview.sha256') }}</dt>
        <dd class="mono-value">{{ certInfo.sha256 || '-' }}</dd>
      </div>
    </dl>

    <div class="document-footer">
      <span><DdLock size="13" /> {{ t('settings.certOverview.privateKey') }}</span>
      <span>BUILT-IN · PEM · X.509</span>
    </div>
    <DdShield class="document-watermark" size="150" />
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatDateTime } from '@/stores/datetimeFormat'

const { t } = useI18n()
import { computed } from 'vue'
import { DdCertificate, DdFileWarning, DdLock, DdShield, DdWarning } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import type { CertInfo } from './certificateTypes'

const props = defineProps<{
  certInfo: CertInfo | null
  loading: boolean
  loadError: string
}>()

const emit = defineEmits<{
  retry: []
}>()

const formattedNotAfter = computed(() => {
  const value = props.certInfo?.not_after
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : formatDateTime(date)
})
</script>

<style scoped>
.certificate-card {
  @apply relative overflow-hidden rounded-xl border border-blue-100 bg-white shadow-sm;
}

.overview-card {
  background:
    radial-gradient(circle at 100% 0%, rgb(var(--c-blue-500) / 0.10), transparent 42%),
    linear-gradient(145deg, rgb(var(--c-white)) 0%, rgb(var(--c-blue-50)) 58%, rgb(var(--c-blue-50)) 100%);
}

.card-topline {
  @apply relative z-10 flex items-center justify-between border-b border-blue-100/70 px-5 py-4;
}

.ca-identity {
  @apply flex items-center gap-3;
}

.ca-mark {
  @apply flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-on-accent shadow-md shadow-blue-200;
}

.ca-identity h3 {
  @apply text-sm font-semibold tracking-wide text-slate-800;
}

.ca-identity p {
  @apply mt-0.5 text-[10px] font-medium tracking-[0.14em] text-slate-400;
}

.root-label {
  @apply rounded-full border border-blue-200 bg-white/70 px-2.5 py-1 text-[10px] font-semibold tracking-[0.16em] text-blue-500;
}

.builtin-label {
  @apply rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[10px] font-semibold tracking-[0.16em] text-emerald-600;
}

.document-heading {
  @apply relative z-10 px-5 pb-4 pt-5;
}

.document-heading h4 {
  @apply text-xl font-semibold tracking-tight text-slate-900;
}

.document-heading p {
  @apply mt-1.5 text-xs leading-5 text-slate-500;
}

.certificate-fields {
  @apply relative z-10 grid grid-cols-1 gap-4 px-5 pb-5 sm:grid-cols-2;
}

.field-block {
  @apply min-w-0 border-t border-slate-200/80 pt-3;
}

.field-wide {
  @apply sm:col-span-2;
}

.field-block dt {
  @apply mb-1.5 text-[10px] font-semibold tracking-[0.12em] text-slate-400;
}

.field-block dd {
  @apply break-words text-xs leading-5 text-slate-700;
}

.mono-value {
  @apply font-mono text-[11px] break-all;
}

.fingerprint-field dd {
  @apply text-blue-700;
}

.document-footer {
  @apply relative z-10 flex items-center justify-between border-t border-blue-100/70 px-5 py-3 text-[10px] tracking-wide text-slate-400;
}

.document-footer span:first-child {
  @apply flex items-center gap-1.5;
}

.document-watermark {
  @apply pointer-events-none absolute -bottom-8 -right-6 text-blue-200/40;
}

.document-loading,
.document-message {
  @apply relative z-10 mx-5 mb-5 flex min-h-44 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 bg-white/60 p-5 text-center text-xs text-slate-500;
}

.document-message p {
  @apply text-sm font-medium text-slate-700;
}

.error-message {
  @apply border-red-200 bg-red-50/60 text-red-500;
}

.loading-spinner {
  @apply h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600;
}
</style>
