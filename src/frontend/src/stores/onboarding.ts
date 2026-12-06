import { computed, ref } from 'vue'

import { toast } from '@/composables/useToast'
import { TOUR_STEPS } from '@/components/onboarding/tourSteps'
import { i18n } from '@/i18n'
import { ipcApiService } from '@/services/api/ipcApiService'
import { navigationStore } from '@/stores/navigation'

const available = ref(false)
const completed = ref(false)
const active = ref(false)
const stepIndex = ref(0)
const finishing = ref(false)
const sessionDismissed = ref(false)

const currentStep = computed(() => TOUR_STEPS[stepIndex.value])
const isFirst = computed(() => stepIndex.value === 0)
const isLast = computed(() => stepIndex.value === TOUR_STEPS.length - 1)
const progressText = computed(() =>
  i18n.global.t('help.onboarding.progress', {
    current: stepIndex.value + 1,
    total: TOUR_STEPS.length
  })
)

function applyCurrentStep(): void {
  const step = currentStep.value
  if (step.proxyTab) {
    navigationStore.openProxyTab(step.proxyTab)
    return
  }
  if (step.settingName) {
    navigationStore.openSettings(step.settingName)
    return
  }
  if (step.module) navigationStore.openModule(step.module)
}

function start(): void {
  stepIndex.value = 0
  sessionDismissed.value = false
  active.value = true
  applyCurrentStep()
}

function maybeAutoStart(): void {
  if (!available.value || completed.value || active.value || sessionDismissed.value) return
  start()
}

function next(): void {
  if (isLast.value) {
    void finish()
    return
  }
  stepIndex.value += 1
  applyCurrentStep()
}

function previous(): void {
  if (isFirst.value) return
  stepIndex.value -= 1
  applyCurrentStep()
}

function close(): void {
  active.value = false
  finishing.value = false
}

async function finish(): Promise<void> {
  if (finishing.value) return
  if (completed.value) {
    sessionDismissed.value = true
    close()
    return
  }

  finishing.value = true
  try {
    const latest = await ipcApiService.getUiSettings()
    await ipcApiService.saveUiSettings({ ...latest, onboardingCompleted: true })
    completed.value = true
  } catch (error) {
    console.warn('Failed to persist onboarding completion:', error)
    toast.warning(i18n.global.t('help.onboarding.persistFailed'))
  } finally {
    sessionDismissed.value = true
    close()
  }
}

function resetForTests(): void {
  available.value = false
  completed.value = false
  active.value = false
  stepIndex.value = 0
  finishing.value = false
  sessionDismissed.value = false
}

export const onboardingStore = {
  available,
  completed,
  active,
  stepIndex,
  finishing,
  currentStep,
  isFirst,
  isLast,
  progressText,
  configure(isCompleted: boolean): void {
    available.value = true
    completed.value = isCompleted
  },
  markUnavailable(): void {
    available.value = false
  },
  maybeAutoStart,
  start,
  next,
  previous,
  skip: finish,
  finish,
  resetForTests
}
