<template>
  <div :class="uploadClasses">
    <!-- 拖拽上传区域 -->
    <div
      v-if="type === 'drag'"
      :class="dragAreaClasses"
      @click="triggerFileSelect"
      @dragover.prevent="handleDragOver"
      @dragleave.prevent="handleDragLeave"
      @drop.prevent="handleDrop"
    >
      <div class="g-upload__drag-content">
        <div class="g-upload__drag-icon">
          <RiUploadCloudLine size="40" />
        </div>
        <div class="g-upload__drag-text">
          {{ dragText || '点击或拖拽文件到此区域上传' }}
        </div>
        <div v-if="tip" class="g-upload__drag-tip">
          {{ tip }}
        </div>
      </div>
    </div>
    
    <!-- 按钮上传 -->
    <button
      v-else-if="type === 'button'"
      :class="buttonClasses"
      :disabled="disabled"
      @click="triggerFileSelect"
    >
      <RiUploadLine size="16" />
      <slot name="button">{{ buttonText || '选择文件' }}</slot>
    </button>
    
    <!-- 图片卡片上传 -->
    <div v-else-if="type === 'card'" class="g-upload__card-list">
      <div
        v-for="(file, index) in fileList"
        :key="getFileKey(file, index)"
        class="g-upload__card-item"
      >
        <div class="g-upload__card-preview">
          <img
            v-if="isImage(file)"
            :src="getFilePreview(file)"
            :alt="file.name"
            class="g-upload__card-image"
          />
          <div v-else class="g-upload__card-file">
            <component :is="getFileIcon(file)" size="24" />
            <span class="g-upload__card-name">{{ file.name }}</span>
          </div>
        </div>
        
        <div class="g-upload__card-actions">
          <button
            v-if="showPreview && isImage(file)"
            class="g-upload__card-action"
            title="预览"
            aria-label="预览"
            @click="handlePreview(file)"
          >
            <RiEyeLine size="14" />
          </button>
          <button
            v-if="showDownload"
            class="g-upload__card-action"
            title="下载"
            aria-label="下载"
            @click="handleDownload(file)"
          >
            <RiDownloadLine size="14" />
          </button>
          <button
            class="g-upload__card-action g-upload__card-action--danger"
            title="移除"
            aria-label="移除"
            @click="handleRemove(file, index)"
          >
            <RiCloseLine size="14" />
          </button>
        </div>
        
        <!-- 上传进度 -->
        <div v-if="file.status === 'uploading'" class="g-upload__card-progress">
          <GProgress :percent="file.percent || 0" size="small" />
        </div>
      </div>
      
      <!-- 添加按钮 -->
      <div
        v-if="!maxCount || fileList.length < maxCount"
        class="g-upload__card-add"
        @click="triggerFileSelect"
      >
        <RiAddLine size="20" />
        <span>上传</span>
      </div>
    </div>
    
    <!-- 文件列表 -->
    <div v-if="showFileList && type !== 'card'" class="g-upload__file-list">
      <div
        v-for="(file, index) in fileList"
        :key="getFileKey(file, index)"
        :class="getFileItemClasses(file)"
      >
        <div class="g-upload__file-info">
          <component :is="getFileIcon(file)" size="16" />
          <span class="g-upload__file-name">{{ file.name }}</span>
          <span class="g-upload__file-size">({{ formatFileSize(file.size) }})</span>
        </div>
        
        <div class="g-upload__file-actions">
          <button
            v-if="showPreview && isImage(file)"
            class="g-upload__file-action"
            title="预览"
            aria-label="预览"
            @click="handlePreview(file)"
          >
            <RiEyeLine size="14" />
          </button>
          <button
            v-if="showDownload"
            class="g-upload__file-action"
            title="下载"
            aria-label="下载"
            @click="handleDownload(file)"
          >
            <RiDownloadLine size="14" />
          </button>
          <button
            class="g-upload__file-action g-upload__file-action--danger"
            title="移除"
            aria-label="移除"
            @click="handleRemove(file, index)"
          >
            <RiCloseLine size="14" />
          </button>
        </div>
        
        <!-- 上传进度 -->
        <div v-if="file.status === 'uploading'" class="g-upload__file-progress">
          <GProgress :percent="file.percent || 0" size="small" />
        </div>
      </div>
    </div>
    
    <!-- 隐藏的文件输入 -->
    <input
      ref="fileInput"
      type="file"
      :accept="accept"
      :multiple="multiple"
      :disabled="disabled"
      class="g-upload__input"
      @change="handleFileSelect"
    />
    
    <!-- 图片预览模态框 -->
    <GModal
      v-model="previewVisible"
      title="图片预览"
      :footer="false"
      size="large"
    >
      <div class="g-upload__preview">
        <img :src="previewImage" :alt="previewFile?.name" class="g-upload__preview-image" />
      </div>
    </GModal>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  RiAddLine,
  RiAlertLine,
  RiCheckboxCircleLine,
  RiCloseLine,
  RiDownloadLine,
  RiEyeLine,
  RiFileLine,
  RiFileTextLine,
  RiFileZipLine,
  RiImageLine,
  RiLoader4Line,
  RiUploadCloudLine,
  RiUploadLine
} from '@remixicon/vue'
import GProgress from '../display/GProgress.vue'
import GModal from '../feedback/GModal.vue'
import type { Component } from 'vue'

export interface UploadFile {
  uid: string
  name: string
  size: number
  type: string
  status: 'ready' | 'uploading' | 'done' | 'error'
  percent?: number
  url?: string
  raw?: File
  response?: any
  error?: any
}

interface FileUploadProps {
  modelValue?: UploadFile[]
  type?: 'button' | 'drag' | 'card'
  accept?: string
  multiple?: boolean
  maxCount?: number
  maxSize?: number // MB
  disabled?: boolean
  showFileList?: boolean
  showPreview?: boolean
  showDownload?: boolean
  buttonText?: string
  buttonIcon?: string
  dragText?: string
  dragIcon?: string
  tip?: string
  size?: 'small' | 'medium' | 'large'
  // 上传函数
  customUpload?: (file: File) => Promise<{ url: string; [key: string]: any }>
  beforeUpload?: (file: File) => boolean | Promise<boolean>
  onProgress?: (percent: number, file: UploadFile) => void
  onSuccess?: (response: any, file: UploadFile) => void
  onError?: (error: any, file: UploadFile) => void
}

const props = withDefaults(defineProps<FileUploadProps>(), {
  modelValue: () => [],
  type: 'button',
  accept: '*/*',
  multiple: false,
  disabled: false,
  showFileList: true,
  showPreview: true,
  showDownload: true,
  dragIcon: 'fas fa-cloud-upload-alt',
  size: 'medium'
})

const emit = defineEmits<{
  'update:modelValue': [files: UploadFile[]]
  change: [file: UploadFile, fileList: UploadFile[]]
  remove: [file: UploadFile, fileList: UploadFile[]]
  preview: [file: UploadFile]
  download: [file: UploadFile]
}>()

// 引用
const fileInput = ref<HTMLInputElement>()

// 状态
const isDragOver = ref(false)
const previewVisible = ref(false)
const previewImage = ref('')
const previewFile = ref<UploadFile>()

// 文件列表
const fileList = computed(() => props.modelValue)

// 样式类
const uploadClasses = computed(() => {
  return [
    'g-upload',
    `g-upload--${props.type}`,
    `g-upload--${props.size}`,
    {
      'g-upload--disabled': props.disabled
    }
  ]
})

const dragAreaClasses = computed(() => {
  return [
    'g-upload__drag-area',
    {
      'g-upload__drag-area--dragover': isDragOver.value,
      'g-upload__drag-area--disabled': props.disabled
    }
  ]
})

const buttonClasses = computed(() => {
  return [
    'g-upload__button',
    'g-button',
    'g-button--primary',
    `g-button--${props.size}`
  ]
})

// 生成文件唯一标识
const generateFileId = (): string => {
  return `upload_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

// 获取文件键值
const getFileKey = (file: UploadFile, index: number): string => {
  return file.uid || `file-${index}`
}

// 获取文件样式类
const getFileItemClasses = (file: UploadFile) => {
  return [
    'g-upload__file-item',
    `g-upload__file-item--${file.status}`
  ]
}

// 判断是否为图片
const isImage = (file: UploadFile): boolean => {
  return file.type.startsWith('image/')
}

// 获取文件图标（按状态与文件类型返回语义图标组件）
const getFileIcon = (file: UploadFile): Component => {
  if (file.status === 'uploading') return RiLoader4Line
  if (file.status === 'error') return RiAlertLine
  if (file.status === 'done') return RiCheckboxCircleLine

  if (isImage(file)) return RiImageLine
  if (file.type.includes('zip')) return RiFileZipLine
  if (
    file.type.includes('pdf') ||
    file.type.includes('word') ||
    file.type.includes('excel') ||
    file.type.includes('text')
  ) return RiFileTextLine

  return RiFileLine
}

// 获取文件预览
const getFilePreview = (file: UploadFile): string => {
  if (file.url) return file.url
  if (file.raw) return URL.createObjectURL(file.raw)
  return ''
}

// 格式化文件大小
const formatFileSize = (size: number): string => {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

// 触发文件选择
const triggerFileSelect = () => {
  if (props.disabled) return
  fileInput.value?.click()
}

// 处理文件选择
const handleFileSelect = (event: Event) => {
  const target = event.target as HTMLInputElement
  const files = Array.from(target.files || [])
  
  handleFiles(files)
  
  // 重置输入框
  target.value = ''
}

// 处理拖拽
const handleDragOver = () => {
  if (!props.disabled) {
    isDragOver.value = true
  }
}

const handleDragLeave = () => {
  isDragOver.value = false
}

const handleDrop = (event: DragEvent) => {
  isDragOver.value = false
  if (props.disabled) return
  
  const files = Array.from(event.dataTransfer?.files || [])
  handleFiles(files)
}

// 处理文件
const handleFiles = async (files: File[]) => {
  let validFiles = files
  
  // 检查文件数量限制
  if (props.maxCount) {
    const remainingSlots = props.maxCount - fileList.value.length
    if (remainingSlots <= 0) return
    validFiles = files.slice(0, remainingSlots)
  }
  
  // 检查文件大小和类型
  validFiles = validFiles.filter(file => {
    if (props.maxSize && file.size > props.maxSize * 1024 * 1024) {
      console.warn(`文件 ${file.name} 超过大小限制 ${props.maxSize}MB`)
      return false
    }
    return true
  })
  
  // 处理每个文件
  for (const file of validFiles) {
    // 前置验证
    if (props.beforeUpload) {
      try {
        const result = await props.beforeUpload(file)
        if (!result) continue
      } catch (error) {
        continue
      }
    }
    
    // 创建上传文件对象
    const uploadFile: UploadFile = {
      uid: generateFileId(),
      name: file.name,
      size: file.size,
      type: file.type,
      status: 'ready',
      raw: file
    }
    
    // 添加到文件列表
    const newFileList = [...fileList.value, uploadFile]
    emit('update:modelValue', newFileList)
    emit('change', uploadFile, newFileList)
    
    // 开始上传
    if (props.customUpload) {
      await uploadFile_(uploadFile)
    }
  }
}

// 上传文件
const uploadFile_ = async (file: UploadFile) => {
  if (!props.customUpload || !file.raw) return
  
  try {
    // 设置上传状态
    file.status = 'uploading'
    file.percent = 0
    
    // 模拟进度更新
    const progressInterval = setInterval(() => {
      if (file.percent! < 90) {
        file.percent = file.percent! + Math.random() * 10
        props.onProgress?.(file.percent, file)
      }
    }, 100)
    
    // 执行上传
    const response = await props.customUpload(file.raw)
    
    clearInterval(progressInterval)
    
    // 更新文件状态
    file.status = 'done'
    file.percent = 100
    file.url = response.url
    file.response = response
    
    props.onSuccess?.(response, file)
    
  } catch (error) {
    file.status = 'error'
    file.error = error
    props.onError?.(error, file)
  }
}

// 删除文件
const handleRemove = (file: UploadFile, index: number) => {
  const newFileList = fileList.value.filter((_, i) => i !== index)
  emit('update:modelValue', newFileList)
  emit('remove', file, newFileList)
}

// 预览文件
const handlePreview = (file: UploadFile) => {
  if (isImage(file)) {
    previewImage.value = getFilePreview(file)
    previewFile.value = file
    previewVisible.value = true
  }
  emit('preview', file)
}

// 下载文件
const handleDownload = (file: UploadFile) => {
  if (file.url) {
    const link = document.createElement('a')
    link.href = file.url
    link.download = file.name
    link.click()
  }
  emit('download', file)
}
</script>

<style scoped>
.g-upload {
  @apply w-full;
}

.g-upload--disabled {
  @apply opacity-50 pointer-events-none;
}

/* 隐藏的文件输入 */
.g-upload__input {
  @apply hidden;
}

/* 拖拽上传区域 */
.g-upload__drag-area {
  @apply border-2 border-dashed border-gray-300 rounded-lg p-8;
  @apply hover:border-blue-400 transition-colors cursor-pointer;
}

.g-upload__drag-area--dragover {
  @apply border-blue-500 bg-blue-50;
}

.g-upload__drag-area--disabled {
  @apply cursor-not-allowed hover:border-gray-300;
}

.g-upload__drag-content {
  @apply text-center;
}

.g-upload__drag-icon {
  @apply text-4xl text-gray-400 mb-4;
}

.g-upload__drag-text {
  @apply text-lg text-gray-600 mb-2;
}

.g-upload__drag-tip {
  @apply text-sm text-gray-500;
}

/* 按钮上传 */
.g-upload__button {
  @apply inline-flex items-center;
}

/* 卡片上传 */
.g-upload__card-list {
  @apply flex flex-wrap gap-4;
}

.g-upload__card-item {
  @apply relative border border-gray-200 rounded-lg overflow-hidden;
  @apply hover:shadow-md transition-shadow;
  width: 104px;
  height: 104px;
}

.g-upload__card-preview {
  @apply w-full h-full flex items-center justify-center bg-gray-50;
}

.g-upload__card-image {
  @apply w-full h-full object-cover;
}

.g-upload__card-file {
  @apply flex flex-col items-center justify-center text-center p-2;
}

.g-upload__card-file i {
  @apply text-2xl text-gray-400 mb-1;
}

.g-upload__card-name {
  @apply text-xs text-gray-600 truncate w-full;
}

.g-upload__card-actions {
  @apply absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center gap-2;
  @apply opacity-0 hover:opacity-100 transition-opacity;
}

.g-upload__card-action {
  @apply w-8 h-8 rounded-full bg-white bg-opacity-80 flex items-center justify-center;
  @apply hover:bg-opacity-100 transition-colors;
}

.g-upload__card-action--danger {
  @apply text-red-600;
}

.g-upload__card-progress {
  @apply absolute bottom-0 left-0 right-0 p-1;
}

.g-upload__card-add {
  @apply border-2 border-dashed border-gray-300 rounded-lg;
  @apply flex flex-col items-center justify-center cursor-pointer;
  @apply hover:border-blue-400 hover:text-blue-600 transition-colors;
  width: 104px;
  height: 104px;
}

.g-upload__card-add i {
  @apply text-2xl mb-1;
}

/* 文件列表 */
.g-upload__file-list {
  @apply mt-4 space-y-2;
}

.g-upload__file-item {
  @apply flex items-center justify-between p-3 border border-gray-200 rounded-lg;
}

.g-upload__file-item--uploading {
  @apply bg-blue-50 border-blue-200;
}

.g-upload__file-item--done {
  @apply bg-green-50 border-green-200;
}

.g-upload__file-item--error {
  @apply bg-red-50 border-red-200;
}

.g-upload__file-info {
  @apply flex items-center gap-2 flex-1 min-w-0;
}

.g-upload__file-icon {
  @apply flex-shrink-0;
}

.g-upload__file-name {
  @apply truncate;
}

.g-upload__file-size {
  @apply text-gray-500 text-sm;
}

.g-upload__file-actions {
  @apply flex items-center gap-1;
}

.g-upload__file-action {
  @apply p-1 rounded hover:bg-gray-100 transition-colors;
}

.g-upload__file-action--danger {
  @apply text-red-600 hover:bg-red-100;
}

.g-upload__file-progress {
  @apply mt-2;
}

/* 预览 */
.g-upload__preview {
  @apply text-center;
}

.g-upload__preview-image {
  @apply max-w-full max-h-96 object-contain;
}

/* 尺寸变体 */
.g-upload--small .g-upload__drag-area {
  @apply p-6;
}

.g-upload--small .g-upload__drag-icon {
  @apply text-3xl mb-3;
}

.g-upload--small .g-upload__drag-text {
  @apply text-base;
}

.g-upload--large .g-upload__drag-area {
  @apply p-12;
}

.g-upload--large .g-upload__drag-icon {
  @apply text-5xl mb-6;
}

.g-upload--large .g-upload__drag-text {
  @apply text-xl;
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-upload__drag-area {
    @apply border-gray-600 text-gray-300;
  }
  
  .g-upload__drag-area--dragover {
    @apply border-blue-400 bg-blue-900 bg-opacity-20;
  }
  
  .g-upload__drag-icon {
    @apply text-gray-500;
  }
  
  .g-upload__card-item {
    @apply border-gray-600;
  }
  
  .g-upload__card-preview {
    @apply bg-gray-700;
  }
  
  .g-upload__card-add {
    @apply border-gray-600 text-gray-400;
    @apply hover:border-blue-400 hover:text-blue-400;
  }
  
  .g-upload__file-item {
    @apply border-gray-600;
  }
  
  .g-upload__file-item--uploading {
    @apply bg-blue-900 bg-opacity-20 border-blue-600;
  }
  
  .g-upload__file-item--done {
    @apply bg-green-900 bg-opacity-20 border-green-600;
  }
  
  .g-upload__file-item--error {
    @apply bg-red-900 bg-opacity-20 border-red-600;
  }
  
  .g-upload__file-name {
    @apply text-gray-200;
  }
  
  .g-upload__file-size {
    @apply text-gray-400;
  }
  
  .g-upload__file-action {
    @apply hover:bg-gray-700;
  }
  
  .g-upload__file-action--danger {
    @apply hover:bg-red-900 hover:bg-opacity-20;
  }
}
</style>