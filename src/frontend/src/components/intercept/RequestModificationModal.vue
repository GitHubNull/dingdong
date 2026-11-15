<template>
  <div v-if="visible" class="modal-overlay" @click="closeModal">
    <div class="modal-container" @click.stop>
      <div class="modal-header">
        <h3 class="modal-title">
          <RiEditLine size="18" class="mr-2" />
          {{ t('proxy.intercept.modModal.title') }}
        </h3>
        <button class="close-btn" @click="closeModal">
          <RiCloseLine size="20" />
        </button>
      </div>
      
      <div class="modal-body">
        <WsFrameEditor
          v-if="kind === 'websocket'"
          :request-id="requestId"
          @forward="handleForward"
        />
        <InterceptEditor
          v-else
          :request-id="requestId"
          @forward="handleForward"
          @close="closeModal"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { watch, onUnmounted } from 'vue'

const { t } = useI18n()
import InterceptEditor from './InterceptEditor.vue'
import WsFrameEditor from './WsFrameEditor.vue'
import { RiEditLine, RiCloseLine } from '@remixicon/vue'

// Props
const props = defineProps<{
  visible: boolean
  requestId: string
  kind?: 'http' | 'websocket' | 'response'
}>()

// Emits
const emit = defineEmits<{
  close: []
  forward: [id: string, action: 'forward' | 'forward_modified' | 'drop']
}>()

// Methods
const closeModal = () => {
  emit('close')
}

const handleForward = (id: string, action: 'forward' | 'forward_modified' | 'drop') => {
  emit('forward', id, action)
  closeModal()
}

// Close modal on escape key
const handleEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.visible) {
    closeModal()
  }
}

// Add/remove event listener for escape key
watch(() => props.visible, (newValue) => {
  if (newValue) {
    document.addEventListener('keydown', handleEscape)
  } else {
    document.removeEventListener('keydown', handleEscape)
  }
})

// Clean up event listener on unmount
onUnmounted(() => {
  document.removeEventListener('keydown', handleEscape)
})
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-container {
  background: white;
  border-radius: 8px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
  width: 90vw;
  height: 85vh;
  max-width: 1200px;
  max-height: 800px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid #e2e8f0;
  background: #f8fafc;
}

.modal-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  color: #374151;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.close-btn {
  padding: 0.5rem;
  border: none;
  background: none;
  color: #6b7280;
  cursor: pointer;
  border-radius: 4px;
  transition: all 0.15s ease;
}

.close-btn:hover {
  background: #f3f4f6;
  color: #374151;
}

.modal-body {
  flex: 1;
  overflow: hidden;
}

/* Ensure the InterceptEditor fills the modal body */
:deep(.intercept-editor) {
  height: 100%;
}
</style>