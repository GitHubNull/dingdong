import uiPreset from 'dingdong-ui/tailwind.preset.js'

// 调色板全部经 CSS 变量支撑：:root 为亮色值（与 Tailwind 默认板逐值一致），
// [data-theme="dark"] 重映射为「墨夜金钟」暗色值（见 src/styles/theme.css / theme-dark.css）。
// 透明度修饰符（bg-gray-200/50）依赖 <alpha-value> 语法，WebKitGTK 下禁用 color-mix。
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]
const scale = (name) =>
  Object.fromEntries(STEPS.map((s) => [s, `rgb(var(--c-${name}-${s}) / <alpha-value>)`]))

const blue = scale('blue')
const green = scale('green')
const amber = scale('amber')
const red = scale('red')

/** @type {import('tailwindcss').Config} */
export default {
  presets: [uiPreset],
  darkMode: ['selector', '[data-theme="dark"]'],
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
    // dingdong-ui 以源码发布，库内 class 字符串须纳入扫描
    "./node_modules/dingdong-ui/src/**/*.{vue,ts,js}",
    "./node_modules/dingdong-icons/src/**/*.{vue,ts,js}",
  ],
  theme: {
    extend: {
      colors: {
        gray: scale('gray'),
        slate: { ...scale('slate'), 950: '#020617' },
        blue,
        red,
        amber,
        green,
        emerald: scale('emerald'),
        yellow: scale('yellow'),
        orange: scale('orange'),
        purple: scale('purple'),
        cyan: scale('cyan'),
        violet: scale('violet'),
        sky: scale('sky'),
        indigo: scale('indigo'),
        pink: scale('pink'),
        white: 'rgb(var(--c-white) / <alpha-value>)',
        black: 'rgb(var(--c-black) / <alpha-value>)',
        // 语义别名与 Tailwind 默认板同源（light 值逐值一致），暗色自动跟随
        primary: blue,
        success: green,
        warning: amber,
        danger: red,
      },
      fontFamily: {
        // 字体栈定义在 src/styles/fonts.css 的 :root 变量（内置 Sarasa Mono SC）
        'mono': ['var(--font-mono)'],
        'sans': ['var(--font-sans)'],
      },
    },
  },
  plugins: [
    function({ addUtilities }) {
      addUtilities({
        '.writing-mode-vertical': {
          'writing-mode': 'vertical-rl',
          'text-orientation': 'mixed',
        },
        // 彩色徽章/按钮上的前景字：亮色=白、暗色=墨（--c-on-accent），供 @apply 使用
        '.text-on-accent': {
          'color': 'rgb(var(--c-on-accent))',
        },
        '.diff-line-added': {
          '@apply bg-green-50 text-green-600 block -mx-4 px-4': {},
        },
        '.diff-line-removed': {
          '@apply bg-red-50 text-red-600 block -mx-4 px-4': {},
        },
        '.diff-line-equal': {
          '@apply text-gray-700': {},
        },
        '.drag-preview': {
          '@apply opacity-60 transform rotate-2 shadow-xl': {},
        },
        // 请求行颜色标记工具类（渐变色随主题变量换肤）
        '.color-red': {
          'background': 'linear-gradient(90deg, rgb(var(--c-red-200)) 0%, rgb(var(--c-red-200) / 0.3) 50%, transparent 100%)',
          'border-left': '6px solid rgb(var(--c-red-600))',
        },
        '.color-orange': {
          'background': 'linear-gradient(90deg, rgb(var(--c-orange-200)) 0%, rgb(var(--c-orange-200) / 0.3) 50%, transparent 100%)',
          'border-left': '6px solid rgb(var(--c-orange-600))',
        },
        '.color-yellow': {
          'background': 'linear-gradient(90deg, rgb(var(--c-yellow-200)) 0%, rgb(var(--c-yellow-200) / 0.3) 50%, transparent 100%)',
          'border-left': '6px solid rgb(var(--c-yellow-600))',
        },
        '.color-green': {
          'background': 'linear-gradient(90deg, rgb(var(--c-green-200)) 0%, rgb(var(--c-green-200) / 0.3) 50%, transparent 100%)',
          'border-left': '6px solid rgb(var(--c-green-600))',
        },
        '.color-blue': {
          'background': 'linear-gradient(90deg, rgb(var(--c-blue-200)) 0%, rgb(var(--c-blue-200) / 0.3) 50%, transparent 100%)',
          'border-left': '6px solid rgb(var(--c-blue-600))',
        },
        '.color-purple': {
          'background': 'linear-gradient(90deg, rgb(var(--c-purple-200)) 0%, rgb(var(--c-purple-200) / 0.3) 50%, transparent 100%)',
          'border-left': '6px solid rgb(var(--c-purple-600))',
        },
        '.color-pink': {
          'background': 'linear-gradient(90deg, rgb(var(--c-pink-100)) 0%, rgb(var(--c-pink-100) / 0.3) 50%, transparent 100%)',
          'border-left': '6px solid rgb(var(--c-pink-600))',
        },
        '.color-gray': {
          'background': 'linear-gradient(90deg, rgb(var(--c-gray-200)) 0%, rgb(var(--c-gray-200) / 0.3) 50%, transparent 100%)',
          'border-left': '6px solid rgb(var(--c-gray-600))',
        },
        // 拖拽区域效果
        '.drag-over': {
          '@apply bg-blue-50 border-2 border-dashed border-blue-500': {},
        },
        // 折叠面板样式
        '.collapsed': {
          '@apply border-l-4 border-l-blue-500 relative': {},
        },
      })
    }
  ],
}
