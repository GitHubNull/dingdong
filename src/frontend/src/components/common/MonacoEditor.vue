<template>
  <div ref="editorContainer" class="monaco-editor-container"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { deleteLineAt, isDeleteLineShortcut } from '@/utils/deleteLine'

// Props
const props = withDefaults(defineProps<{
  value?: string
  language?: string
  height?: number | string
  readOnly?: boolean
  theme?: string
}>(), {
  value: '',
  language: 'plaintext',
  height: 400,
  readOnly: false,
  theme: 'vs'
})

// Emits
const emit = defineEmits<{
  change: [value: string]
}>()

// 响应式数据
const editorContainer = ref<HTMLElement>()
let editor: any = null
let monaco: any = null

// 加载Monaco Editor
const loadMonaco = async () => {
  try {
    // 使用动态导入加载Monaco Editor
    // 注意：这里需要配置webpack或vite来处理Monaco Editor的加载
    // 为了简化，我们使用textarea作为fallback
    console.log('Monaco Editor not available, using textarea fallback')
    createFallbackEditor()
  } catch (error) {
    console.warn('Failed to load Monaco Editor, using textarea fallback:', error)
    createFallbackEditor()
  }
}

// 创建fallback编辑器（使用textarea）
const createFallbackEditor = () => {
  if (!editorContainer.value) return
  
  const textarea = document.createElement('textarea')
  textarea.value = props.value || ''
  textarea.readOnly = props.readOnly
  textarea.style.width = '100%'
  textarea.style.height = typeof props.height === 'number' ? `${props.height}px` : props.height.toString()
  textarea.style.border = '1px solid rgb(var(--c-gray-300))'
  textarea.style.borderRadius = '4px'
  textarea.style.padding = '0.75rem'
  textarea.style.fontFamily = '"JetBrains Mono", "Monaco", monospace'
  textarea.style.fontSize = '0.875rem'
  textarea.style.lineHeight = '1.5'
  textarea.style.resize = 'none'
  textarea.style.outline = 'none'
  
  textarea.addEventListener('input', (e) => {
    const target = e.target as HTMLTextAreaElement
    emit('change', target.value)
  })

  textarea.addEventListener('keydown', (e) => {
    if (props.readOnly || !isDeleteLineShortcut(e)) return
    e.preventDefault()
    const result = deleteLineAt(textarea.value, textarea.selectionStart, textarea.selectionEnd)
    textarea.value = result.text
    textarea.setSelectionRange(result.caret, result.caret)
    emit('change', result.text)
  })
  
  textarea.addEventListener('focus', () => {
    textarea.style.borderColor = 'rgb(var(--c-blue-500))'
    textarea.style.boxShadow = '0 0 0 1px rgb(var(--c-blue-500))'
  })
  
  textarea.addEventListener('blur', () => {
    textarea.style.borderColor = 'rgb(var(--c-gray-300))'
    textarea.style.boxShadow = 'none'
  })
  
  editorContainer.value.appendChild(textarea)
  
  // 保存引用以便更新
  editor = {
    setValue: (value: string) => {
      textarea.value = value
    },
    getValue: () => {
      return textarea.value
    },
    dispose: () => {
      if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea)
      }
    }
  }
}

// 监听props变化
watch(() => props.value, (newValue) => {
  if (editor && editor.getValue() !== newValue) {
    editor.setValue(newValue || '')
  }
})

watch(() => props.language, (newLanguage) => {
  if (editor && monaco) {
    const model = editor.getModel()
    if (model) {
      monaco.editor.setModelLanguage(model, newLanguage)
    }
  }
})

// 生命周期
onMounted(async () => {
  await nextTick()
  await loadMonaco()
})

onUnmounted(() => {
  if (editor) {
    editor.dispose()
  }
})

// 暴露方法
defineExpose({
  getValue: () => editor?.getValue() || '',
  setValue: (value: string) => editor?.setValue(value),
  focus: () => editor?.focus()
})
</script>

<style scoped>
.monaco-editor-container {
  width: 100%;
  height: 100%;
  border: 1px solid rgb(var(--c-slate-200));
  border-radius: 4px;
  overflow: hidden;
}
</style>