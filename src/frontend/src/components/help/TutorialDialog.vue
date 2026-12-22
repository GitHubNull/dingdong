<template>
  <GModal
    :model-value="modelValue"
    size="xlarge"
    draggable
    resizable
    maximizable
    body-class="g-modal__body--flush"
    :title="t('help.tutorial.title')"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="tutorial-dialog">
      <nav class="tutorial-dialog__nav" :aria-label="t('help.tutorial.navLabel')">
        <button
          v-for="chapter in CHAPTERS"
          :key="chapter"
          type="button"
          class="tutorial-dialog__nav-item"
          :class="{ 'tutorial-dialog__nav-item--active': active === chapter }"
          :aria-current="active === chapter ? 'true' : undefined"
          @click="active = chapter"
        >
          {{ t(`help.tutorial.chapters.${chapter}.title`) }}
        </button>
      </nav>
      <section class="tutorial-dialog__content">
        <h4 class="tutorial-dialog__heading">
          {{ t(`help.tutorial.chapters.${active}.title`) }}
        </h4>
        <img
          class="tutorial-dialog__image"
          :src="chapterImages[active]"
          :alt="t(`help.tutorial.chapters.${active}.imageAlt`)"
        />
        <p class="tutorial-dialog__body">
          {{ t(`help.tutorial.chapters.${active}.body`) }}
        </p>
      </section>
    </div>
    <template #footer>
      <GButton variant="toolbar" size="sm" @click="emit('replay')">
        {{ t('help.onboarding.replay') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import imgQuickstart from '@/assets/help/tutorial-quickstart.png'
import imgCapture from '@/assets/help/tutorial-capture.png'
import imgIntercept from '@/assets/help/tutorial-intercept.png'
import imgRepeater from '@/assets/help/tutorial-repeater.png'
import imgIntruder from '@/assets/help/tutorial-intruder.png'
import imgFilter from '@/assets/help/tutorial-filter.png'
import imgMore from '@/assets/help/tutorial-more.png'

const CHAPTERS = [
  'quickStart',
  'capture',
  'intercept',
  'repeater',
  'intruder',
  'filter',
  'more'
] as const
type ChapterId = (typeof CHAPTERS)[number]

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  replay: []
}>()

const { t } = useI18n()
const active = ref<ChapterId>('quickStart')

const chapterImages: Record<ChapterId, string> = {
  quickStart: imgQuickstart,
  capture: imgCapture,
  intercept: imgIntercept,
  repeater: imgRepeater,
  intruder: imgIntruder,
  filter: imgFilter,
  more: imgMore
}

// GModal 关闭即销毁插槽内容，但本组件实例常驻：每次打开复位到第一章
watch(
  () => props.modelValue,
  (open) => {
    if (open) active.value = 'quickStart'
  }
)
</script>

<style scoped>
.tutorial-dialog {
  @apply flex h-full min-h-0;
}

.tutorial-dialog__nav {
  @apply flex w-44 flex-none flex-col gap-1 overflow-y-auto border-r border-gray-200 p-3;
}

.tutorial-dialog__nav-item {
  @apply rounded-lg px-3 py-2 text-left text-sm text-gray-600 transition-colors;
}

.tutorial-dialog__nav-item:hover {
  @apply bg-gray-50 text-gray-900;
}

.tutorial-dialog__nav-item--active,
.tutorial-dialog__nav-item--active:hover {
  @apply bg-blue-50 font-medium text-blue-600;
}

.tutorial-dialog__content {
  @apply min-w-0 flex-1 overflow-y-auto p-6;
}

.tutorial-dialog__heading {
  @apply text-lg font-semibold text-gray-900;
}

.tutorial-dialog__image {
  @apply mt-4 w-full rounded-lg border border-gray-200;
}

.tutorial-dialog__body {
  @apply mt-4 text-sm leading-6 text-gray-700;
  white-space: pre-line;
}
</style>
