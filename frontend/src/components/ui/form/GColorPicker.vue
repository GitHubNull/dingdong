<template>
  <div class="g-color-picker">
    <div class="g-color-picker__trigger" @click="togglePicker">
      <div 
        class="g-color-picker__preview"
        :style="{ backgroundColor: modelValue }"
      ></div>
      <GInput
        v-if="showInput"
        :modelValue="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        @update:modelValue="handleInputChange"
      />
      <GButton v-else :disabled="disabled">
        选择颜色
      </GButton>
    </div>

    <Teleport to="body">
      <div
        v-if="visible"
        class="g-color-picker__overlay"
        @click="hidePicker"
      >
        <div class="g-color-picker__panel" @click.stop>
          <!-- Color palette -->
          <div class="g-color-picker__palette">
            <canvas
              ref="canvasRef"
              width="200"
              height="200"
              class="g-color-picker__canvas"
              @click="handleCanvasClick"
              @mousemove="handleCanvasMouseMove"
              @mousedown="startCanvasDrag"
              @mouseup="stopCanvasDrag"
            ></canvas>
            
            <!-- Saturation/Lightness cursor -->
            <div 
              class="g-color-picker__cursor"
              :style="cursorStyle"
            ></div>
          </div>

          <!-- Hue slider -->
          <div class="g-color-picker__hue-slider">
            <div 
              class="g-color-picker__hue-track"
              @click="handleHueClick"
            ></div>
            <div 
              class="g-color-picker__hue-handle"
              :style="{ left: `${huePercent}%` }"
            ></div>
          </div>

          <!-- Alpha slider -->
          <div v-if="showAlpha" class="g-color-picker__alpha-slider">
            <div 
              class="g-color-picker__alpha-track"
              :style="{ background: alphaGradient }"
              @click="handleAlphaClick"
            ></div>
            <div 
              class="g-color-picker__alpha-handle"
              :style="{ left: `${alphaPercent}%` }"
            ></div>
          </div>

          <!-- Preset colors -->
          <div v-if="presets.length" class="g-color-picker__presets">
            <div class="g-color-picker__presets-title">预设颜色</div>
            <div class="g-color-picker__presets-grid">
              <div
                v-for="preset in presets"
                :key="preset"
                class="g-color-picker__preset"
                :style="{ backgroundColor: preset }"
                @click="selectPreset(preset)"
              ></div>
            </div>
          </div>

          <!-- Format inputs -->
          <div class="g-color-picker__inputs">
            <div class="g-color-picker__format-tabs">
              <button
                v-for="format in formats"
                :key="format"
                :class="['g-color-picker__format-tab', { active: currentFormat === format }]"
                @click="currentFormat = format"
              >
                {{ format.toUpperCase() }}
              </button>
            </div>
            
            <div class="g-color-picker__format-inputs">
              <template v-if="currentFormat === 'hex'">
                <GInput
                  :modelValue="hexValue"
                  placeholder="#000000"
                  @update:modelValue="handleHexChange"
                />
              </template>
              
              <template v-else-if="currentFormat === 'rgb'">
                <GNumberInput :modelValue="rgb.r" :min="0" :max="255" @update:modelValue="(v) => updateRGB('r', v ?? null)" />
                <GNumberInput :modelValue="rgb.g" :min="0" :max="255" @update:modelValue="(v) => updateRGB('g', v ?? null)" />
                <GNumberInput :modelValue="rgb.b" :min="0" :max="255" @update:modelValue="(v) => updateRGB('b', v ?? null)" />
              </template>
              
              <template v-else-if="currentFormat === 'hsl'">
                <GNumberInput :modelValue="hsl.h" :min="0" :max="360" @update:modelValue="(v) => updateHSL('h', v ?? null)" />
                <GNumberInput :modelValue="hsl.s" :min="0" :max="100" @update:modelValue="(v) => updateHSL('s', v ?? null)" />
                <GNumberInput :modelValue="hsl.l" :min="0" :max="100" @update:modelValue="(v) => updateHSL('l', v ?? null)" />
              </template>
            </div>
          </div>

          <!-- Actions -->
          <div class="g-color-picker__actions">
            <GButton variant="secondary" @click="hidePicker">取消</GButton>
            <GButton @click="confirmColor">确定</GButton>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import GButton from '../basic/GButton.vue'
import GInput from '../basic/GInput.vue'
import GNumberInput from '../basic/GNumberInput.vue'

interface Props {
  modelValue: string
  disabled?: boolean
  showInput?: boolean
  showAlpha?: boolean
  placeholder?: string
  presets?: string[]
  formats?: ('hex' | 'rgb' | 'hsl')[]
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  showInput: true,
  showAlpha: false,
  placeholder: '#000000',
  presets: () => [
    '#FF0000', '#FF8000', '#FFFF00', '#80FF00', '#00FF00', '#00FF80',
    '#00FFFF', '#0080FF', '#0000FF', '#8000FF', '#FF00FF', '#FF0080',
    '#000000', '#404040', '#808080', '#C0C0C0', '#FFFFFF'
  ],
  formats: () => ['hex', 'rgb', 'hsl']
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

const visible = ref(false)
const canvasRef = ref<HTMLCanvasElement>()
const currentFormat = ref<'hex' | 'rgb' | 'hsl'>('hex')
const isDragging = ref(false)

// Color state
const hue = ref(0)
const saturation = ref(100)
const lightness = ref(50)
const alpha = ref(1)

// Convert color functions
const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 0, g: 0, b: 0 }
}

const rgbToHex = (r: number, g: number, b: number) => {
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)
}

const hslToRgb = (h: number, s: number, l: number) => {
  h /= 360
  s /= 100
  l /= 100

  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs((h * 6) % 2 - 1))
  const m = l - c / 2

  let r = 0, g = 0, b = 0

  if (0 <= h && h < 1/6) {
    r = c; g = x; b = 0
  } else if (1/6 <= h && h < 2/6) {
    r = x; g = c; b = 0
  } else if (2/6 <= h && h < 3/6) {
    r = 0; g = c; b = x
  } else if (3/6 <= h && h < 4/6) {
    r = 0; g = x; b = c
  } else if (4/6 <= h && h < 5/6) {
    r = x; g = 0; b = c
  } else if (5/6 <= h && h < 1) {
    r = c; g = 0; b = x
  }

  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255)
  }
}

const rgbToHsl = (r: number, g: number, b: number) => {
  r /= 255
  g /= 255
  b /= 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0, s = 0, l = (max + min) / 2

  if (max === min) {
    h = s = 0
  } else {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)

    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break
      case g: h = (b - r) / d + 2; break
      case b: h = (r - g) / d + 4; break
    }
    h /= 6
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  }
}

// Computed properties
const rgb = computed(() => hslToRgb(hue.value, saturation.value, lightness.value))
const hsl = computed(() => ({ h: hue.value, s: saturation.value, l: lightness.value }))
const hexValue = computed(() => rgbToHex(rgb.value.r, rgb.value.g, rgb.value.b))

const huePercent = computed(() => (hue.value / 360) * 100)
const alphaPercent = computed(() => alpha.value * 100)

const alphaGradient = computed(() => {
  const color = `rgb(${rgb.value.r}, ${rgb.value.g}, ${rgb.value.b})`
  return `linear-gradient(to right, transparent, ${color})`
})

const cursorStyle = computed(() => ({
  left: `${saturation.value}%`,
  top: `${100 - lightness.value}%`
}))

// Methods
const togglePicker = () => {
  if (!props.disabled) {
    visible.value = !visible.value
  }
}

const hidePicker = () => {
  visible.value = false
}

const confirmColor = () => {
  emit('update:modelValue', hexValue.value)
  emit('change', hexValue.value)
  hidePicker()
}

const selectPreset = (color: string) => {
  emit('update:modelValue', color)
  emit('change', color)
  hidePicker()
}

const handleInputChange = (value: string) => {
  emit('update:modelValue', value)
}

const handleHexChange = (value: string) => {
  if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
    const rgb = hexToRgb(value)
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)
    hue.value = hsl.h
    saturation.value = hsl.s
    lightness.value = hsl.l
  }
}

const updateRGB = (component: 'r' | 'g' | 'b', value: number | null) => {
  if (value === null) return
  const newRgb = { ...rgb.value, [component]: value }
  const hsl = rgbToHsl(newRgb.r, newRgb.g, newRgb.b)
  hue.value = hsl.h
  saturation.value = hsl.s
  lightness.value = hsl.l
}

const updateHSL = (component: 'h' | 's' | 'l', value: number | null) => {
  if (value === null) return
  if (component === 'h') hue.value = value
  else if (component === 's') saturation.value = value
  else if (component === 'l') lightness.value = value
}

const handleCanvasClick = (event: MouseEvent) => {
  const rect = canvasRef.value?.getBoundingClientRect()
  if (!rect) return

  const x = event.clientX - rect.left
  const y = event.clientY - rect.top

  saturation.value = (x / rect.width) * 100
  lightness.value = 100 - (y / rect.height) * 100
}

const handleHueClick = (event: MouseEvent) => {
  const rect = (event.target as HTMLElement).getBoundingClientRect()
  const x = event.clientX - rect.left
  hue.value = (x / rect.width) * 360
}

const handleAlphaClick = (event: MouseEvent) => {
  const rect = (event.target as HTMLElement).getBoundingClientRect()
  const x = event.clientX - rect.left
  alpha.value = x / rect.width
}

// Canvas drawing
const drawCanvas = () => {
  const canvas = canvasRef.value
  if (!canvas) return

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const width = canvas.width
  const height = canvas.height

  // Draw hue background
  const hueColor = `hsl(${hue.value}, 100%, 50%)`
  ctx.fillStyle = hueColor
  ctx.fillRect(0, 0, width, height)

  // Draw saturation gradient
  const satGradient = ctx.createLinearGradient(0, 0, width, 0)
  satGradient.addColorStop(0, 'white')
  satGradient.addColorStop(1, 'transparent')
  ctx.fillStyle = satGradient
  ctx.fillRect(0, 0, width, height)

  // Draw lightness gradient
  const lightGradient = ctx.createLinearGradient(0, 0, 0, height)
  lightGradient.addColorStop(0, 'transparent')
  lightGradient.addColorStop(1, 'black')
  ctx.fillStyle = lightGradient
  ctx.fillRect(0, 0, width, height)
}

// Initialize from modelValue
const initFromValue = () => {
  if (props.modelValue) {
    const rgb = hexToRgb(props.modelValue)
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)
    hue.value = hsl.h
    saturation.value = hsl.s
    lightness.value = hsl.l
  }
}

// Drag handlers
const startCanvasDrag = () => {
  isDragging.value = true
}

const stopCanvasDrag = () => {
  isDragging.value = false
}

const handleCanvasMouseMove = (event: MouseEvent) => {
  if (isDragging.value) {
    handleCanvasClick(event)
  }
}

onMounted(() => {
  initFromValue()
  drawCanvas()
})

watch([hue, saturation, lightness], drawCanvas)
watch(() => props.modelValue, initFromValue)
</script>

<style scoped>
.g-color-picker__trigger {
  @apply flex items-center gap-2;
}

.g-color-picker__preview {
  @apply w-8 h-8 border border-gray-300 rounded cursor-pointer;
}

.g-color-picker__overlay {
  @apply fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center;
}

.g-color-picker__panel {
  @apply bg-white rounded-lg shadow-xl p-4 w-80;
}

.g-color-picker__palette {
  @apply relative mb-4;
}

.g-color-picker__canvas {
  @apply w-full h-48 cursor-crosshair rounded;
}

.g-color-picker__cursor {
  @apply absolute w-3 h-3 border-2 border-white rounded-full shadow-sm pointer-events-none transform -translate-x-1/2 -translate-y-1/2;
}

.g-color-picker__hue-slider,
.g-color-picker__alpha-slider {
  @apply relative h-4 mb-4 rounded cursor-pointer;
}

.g-color-picker__hue-track {
  @apply w-full h-full rounded;
  background: linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000);
}

.g-color-picker__alpha-track {
  @apply w-full h-full rounded border border-gray-200;
  background-image: 
    linear-gradient(45deg, #ccc 25%, transparent 25%),
    linear-gradient(-45deg, #ccc 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #ccc 75%),
    linear-gradient(-45deg, transparent 75%, #ccc 75%);
  background-size: 8px 8px;
  background-position: 0 0, 0 4px, 4px -4px, -4px 0px;
}

.g-color-picker__hue-handle,
.g-color-picker__alpha-handle {
  @apply absolute top-0 w-2 h-full bg-white border border-gray-300 rounded cursor-pointer transform -translate-x-1/2;
}

.g-color-picker__presets {
  @apply mb-4;
}

.g-color-picker__presets-title {
  @apply text-sm font-medium text-gray-700 mb-2;
}

.g-color-picker__presets-grid {
  @apply grid grid-cols-8 gap-1;
}

.g-color-picker__preset {
  @apply w-6 h-6 border border-gray-200 rounded cursor-pointer hover:scale-110 transition-transform;
}

.g-color-picker__inputs {
  @apply mb-4;
}

.g-color-picker__format-tabs {
  @apply flex gap-1 mb-2;
}

.g-color-picker__format-tab {
  @apply px-2 py-1 text-xs border border-gray-200 rounded cursor-pointer hover:bg-gray-50;
}

.g-color-picker__format-tab.active {
  @apply bg-primary-500 text-white border-primary-500;
}

.g-color-picker__format-inputs {
  @apply flex gap-2;
}

.g-color-picker__actions {
  @apply flex justify-end gap-2;
}
</style>