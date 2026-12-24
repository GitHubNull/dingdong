<template>
  <div class="response-mods-tab">
    <div class="section-header">
      <div class="section-heading">
        <h4>{{ t('proxyAuto.responseMods.sectionTitle') }}</h4>
        <p>{{ t('proxyAuto.responseMods.sectionHint') }}</p>
      </div>
    </div>

    <div class="switch-list">
      <div v-for="item in switchItems" :key="item.key" class="switch-row">
        <div class="switch-text">
          <h4>{{ t(item.titleKey) }}</h4>
          <p>{{ t(item.hintKey) }}</p>
          <p v-if="item.key === 'highlightUnhiddenFields' && !mods.unhideHiddenFormFields" class="switch-note">
            {{ t('proxyAuto.responseMods.highlightHint') }}
          </p>
        </div>
        <GSwitch
          :model-value="mods[item.key]"
          @update:model-value="setSwitch(item.key, $event)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import type { ProxyAutoResponseMods } from '@/services/api'

const props = defineProps<{
  mods: ProxyAutoResponseMods
}>()

const emit = defineEmits<{
  'update:mods': [value: ProxyAutoResponseMods]
}>()

const { t } = useI18n()

const setSwitch = (key: keyof ProxyAutoResponseMods, value: boolean) => {
  emit('update:mods', { ...props.mods, [key]: value })
}

const switchItems: Array<{ key: keyof ProxyAutoResponseMods; titleKey: string; hintKey: string }> = [
  { key: 'unhideHiddenFormFields', titleKey: 'proxyAuto.responseMods.switches.unhideHiddenFormFields', hintKey: 'proxyAuto.responseMods.switches.unhideHiddenFormFieldsHint' },
  { key: 'highlightUnhiddenFields', titleKey: 'proxyAuto.responseMods.switches.highlightUnhiddenFields', hintKey: 'proxyAuto.responseMods.switches.highlightUnhiddenFieldsHint' },
  { key: 'enableDisabledFormFields', titleKey: 'proxyAuto.responseMods.switches.enableDisabledFormFields', hintKey: 'proxyAuto.responseMods.switches.enableDisabledFormFieldsHint' },
  { key: 'removeInputLengthLimits', titleKey: 'proxyAuto.responseMods.switches.removeInputLengthLimits', hintKey: 'proxyAuto.responseMods.switches.removeInputLengthLimitsHint' },
  { key: 'removeJsFormValidation', titleKey: 'proxyAuto.responseMods.switches.removeJsFormValidation', hintKey: 'proxyAuto.responseMods.switches.removeJsFormValidationHint' },
  { key: 'removeAllJavascript', titleKey: 'proxyAuto.responseMods.switches.removeAllJavascript', hintKey: 'proxyAuto.responseMods.switches.removeAllJavascriptHint' },
  { key: 'removeObjectTags', titleKey: 'proxyAuto.responseMods.switches.removeObjectTags', hintKey: 'proxyAuto.responseMods.switches.removeObjectTagsHint' },
  { key: 'convertHttpsLinksToHttp', titleKey: 'proxyAuto.responseMods.switches.convertHttpsLinksToHttp', hintKey: 'proxyAuto.responseMods.switches.convertHttpsLinksToHttpHint' },
  { key: 'removeSecureCookieFlag', titleKey: 'proxyAuto.responseMods.switches.removeSecureCookieFlag', hintKey: 'proxyAuto.responseMods.switches.removeSecureCookieFlagHint' }
]
</script>

<style scoped>
.response-mods-tab {
  @apply h-full min-h-0 overflow-y-auto;
}
.section-header {
  @apply flex items-start justify-between gap-4 px-4 py-3 border-b border-gray-200;
}
.section-heading h4 {
  @apply text-sm font-semibold text-gray-800;
}
.section-heading p {
  @apply text-xs text-gray-500 mt-1;
}
.switch-list {
  @apply divide-y divide-gray-100;
}
.switch-row {
  @apply flex items-start justify-between gap-4 px-4 py-2.5;
}
.switch-text h4 {
  @apply text-sm font-medium text-gray-700;
}
.switch-text p {
  @apply text-xs text-gray-500 mt-0.5;
}
.switch-note {
  @apply text-amber-600;
}
</style>
