<template>
  <div class="swing-card-layout" :style="containerStyle" :data-nav-position="navigationPosition">
    <!-- 卡片导航 -->
    <div v-if="showNavigation" class="card-navigation" :class="navigationPosition">
      <button
        v-for="card in cards"
        :key="card.name"
        class="card-nav-btn"
        :class="{ active: currentCard === card.name }"
        @click="showCard(card.name)"
      >
        <i v-if="card.icon" :class="card.icon" class="mr-2" />
        {{ card.title || card.name }}
      </button>
    </div>
    
    <!-- 卡片内容区域 -->
    <div class="card-container" :style="cardContainerStyle">
      <!--
        不用 <Transition mode="out-in">：WebKitGTK 中 leave 过渡的 transitionend
        可能永不触发，Vue 会一直等待，导致新卡片永远不插入（界面空白且无法恢复）。
        改用 key 重挂载 + CSS keyframes 淡入，动画不依赖任何 JS 事件。
      -->
      <div
        :key="currentCard"
        class="card-content active"
        :class="{ 'card-switch-fade': transitionName }"
      >
        <template v-for="card in cards" :key="card.name">
          <div v-if="currentCard === card.name" class="card-inner">
            <slot :name="card.name" :card="card" />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'

interface Card {
  name: string
  title?: string
  icon?: string
  disabled?: boolean
}

interface Props {
  /** 卡片列表 */
  cards: Card[]
  /** 初始显示的卡片 */
  initialCard?: string
  /** 是否显示导航 */
  showNavigation?: boolean
  /** 导航位置 */
  navigationPosition?: 'top' | 'bottom' | 'left' | 'right'
  /** 切换动画 */
  transition?: 'fade' | 'slide' | 'flip' | 'zoom' | 'none'
  /** 动画持续时间 */
  transitionDuration?: number
  /** 容器高度 */
  height?: number | string
  /** 容器宽度 */
  width?: number | string
  /** 水平间距 */
  hgap?: number
  /** 垂直间距 */
  vgap?: number
}

interface Emits {
  (e: 'card-change', cardName: string, oldCard: string): void
  (e: 'before-show', cardName: string): void
  (e: 'after-show', cardName: string): void
}

const props = withDefaults(defineProps<Props>(), {
  initialCard: '',
  showNavigation: true,
  navigationPosition: 'top',
  transition: 'fade',
  transitionDuration: 300,
  height: '100%',
  width: '100%',
  hgap: 0,
  vgap: 0
})

const emit = defineEmits<Emits>()

const currentCard = ref<string>('')

const formatSize = (size: number | string): string => {
  return typeof size === 'number' ? `${size}px` : size
}

const containerStyle = computed(() => ({
  height: formatSize(props.height),
  width: formatSize(props.width),
  gap: `${props.vgap}px ${props.hgap}px`
}))

const cardContainerStyle = computed(() => ({
  '--transition-duration': `${props.transitionDuration}ms`
}))

const transitionName = computed(() => {
  switch (props.transition) {
    case 'slide':
      return 'card-slide'
    case 'flip':
      return 'card-flip'
    case 'zoom':
      return 'card-zoom'
    case 'fade':
      return 'card-fade'
    default:
      return ''
  }
})

// 方法
const showCard = (cardName: string) => {
  if (cardName === currentCard.value) return

  const card = props.cards.find(c => c.name === cardName)
  if (!card || card.disabled) return

  const oldCard = currentCard.value
  emit('before-show', cardName)
  currentCard.value = cardName
  emit('card-change', cardName, oldCard)
  // after-show 不再依赖 transitionend（WebKitGTK 下可能不触发），用定时器保证必达
  setTimeout(() => {
    if (currentCard.value === cardName) {
      emit('after-show', cardName)
    }
  }, props.transitionDuration)
}

const next = () => {
  const currentIndex = props.cards.findIndex(c => c.name === currentCard.value)
  const nextIndex = (currentIndex + 1) % props.cards.length
  showCard(props.cards[nextIndex].name)
}

const previous = () => {
  const currentIndex = props.cards.findIndex(c => c.name === currentCard.value)
  const prevIndex = currentIndex <= 0 ? props.cards.length - 1 : currentIndex - 1
  showCard(props.cards[prevIndex].name)
}

const first = () => {
  if (props.cards.length > 0) {
    showCard(props.cards[0].name)
  }
}

const last = () => {
  if (props.cards.length > 0) {
    showCard(props.cards[props.cards.length - 1].name)
  }
}

// 初始化
onMounted(() => {
  if (props.initialCard && props.cards.find(c => c.name === props.initialCard)) {
    currentCard.value = props.initialCard
  } else if (props.cards.length > 0) {
    currentCard.value = props.cards[0].name
  }
})

// 监听cards变化
watch(() => props.cards, (newCards) => {
  if (newCards.length === 0) {
    currentCard.value = ''
  } else if (!newCards.find(c => c.name === currentCard.value)) {
    currentCard.value = newCards[0].name
  }
})

// 监听initialCard变化 - 修复重放模块切换问题
watch(() => props.initialCard, (newInitialCard) => {
  if (newInitialCard && props.cards.find(c => c.name === newInitialCard)) {
    showCard(newInitialCard)
  }
})

// 暴露方法供外部调用
defineExpose({
  showCard,
  next,
  previous,
  first,
  last,
  currentCard: computed(() => currentCard.value)
})
</script>

<style scoped>
.swing-card-layout {
  @apply flex h-full w-full overflow-hidden;
  flex-direction: column; /* 默认垂直布局 */
}

/* 根据navigationPosition动态应用类名 - 修复：使用属性选择器代替 :where() 以兼容旧版 WebView */
.swing-card-layout[data-nav-position="top"] {
  flex-direction: column;
}

.swing-card-layout[data-nav-position="bottom"] {
  flex-direction: column-reverse;
}

.swing-card-layout[data-nav-position="left"] {
  flex-direction: row;
}

.swing-card-layout[data-nav-position="right"] {
  flex-direction: row-reverse;
}

.card-navigation {
  @apply flex gap-1 p-2 bg-gray-50 border-gray-200;
}

.card-navigation.top,
.card-navigation.bottom {
  @apply border-b flex-row overflow-x-auto;
}

.card-navigation.left,
.card-navigation.right {
  @apply border-r flex-col overflow-y-auto;
}

.card-nav-btn {
  @apply px-3 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded 
         hover:text-gray-900 hover:border-gray-300 transition-colors whitespace-nowrap;
}

.card-nav-btn.active {
  @apply text-blue-600 bg-blue-50 border-blue-200;
}

.card-nav-btn:disabled {
  @apply opacity-50 cursor-not-allowed;
}

.card-container {
  @apply flex-1 relative overflow-hidden;
}

.card-content {
  @apply w-full h-full;
}

.card-content.active {
  @apply relative;
}

.card-inner {
  @apply w-full h-full;
}

/* key 重挂载触发的淡入动画（替代原 out-in Transition，兼容 WebKitGTK） */
.card-switch-fade {
  animation: card-fade-in var(--transition-duration, 300ms) ease;
}

@keyframes card-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>