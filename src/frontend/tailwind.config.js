import uiPreset from 'dingdong-ui/tailwind.preset.js'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [uiPreset],
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
    // dingdong-ui 以源码发布，库内 class 字符串须纳入扫描
    "./node_modules/dingdong-ui/src/**/*.{vue,ts,js}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
        },
        success: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
        },
        warning: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
        },
        danger: {
          50: '#fef2f2',
          100: '#fee2e2',
          200: '#fecaca',
          300: '#fca5a5',
          400: '#f87171',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
          800: '#991b1b',
          900: '#7f1d1d',
        },
      },
      fontFamily: {
        'mono': ['JetBrains Mono', 'Monaco', 'Consolas', 'monospace'],
        'sans': ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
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
        // 请求行颜色标记工具类
        '.color-red': {
          'background': 'linear-gradient(90deg, #fecaca 0%, rgba(254, 202, 202, 0.3) 50%, transparent 100%)',
          'border-left': '6px solid #dc2626',
        },
        '.color-orange': {
          'background': 'linear-gradient(90deg, #fed7aa 0%, rgba(254, 215, 170, 0.3) 50%, transparent 100%)',
          'border-left': '6px solid #ea580c',
        },
        '.color-yellow': {
          'background': 'linear-gradient(90deg, #fef08a 0%, rgba(254, 240, 138, 0.3) 50%, transparent 100%)',
          'border-left': '6px solid #ca8a04',
        },
        '.color-green': {
          'background': 'linear-gradient(90deg, #bbf7d0 0%, rgba(187, 247, 208, 0.3) 50%, transparent 100%)',
          'border-left': '6px solid #16a34a',
        },
        '.color-blue': {
          'background': 'linear-gradient(90deg, #bfdbfe 0%, rgba(191, 219, 254, 0.3) 50%, transparent 100%)',
          'border-left': '6px solid #2563eb',
        },
        '.color-purple': {
          'background': 'linear-gradient(90deg, #e9d5ff 0%, rgba(233, 213, 255, 0.3) 50%, transparent 100%)',
          'border-left': '6px solid #9333ea',
        },
        '.color-pink': {
          'background': 'linear-gradient(90deg, #fce7f3 0%, rgba(252, 231, 243, 0.3) 50%, transparent 100%)',
          'border-left': '6px solid #db2777',
        },
        '.color-gray': {
          'background': 'linear-gradient(90deg, #e5e7eb 0%, rgba(229, 231, 235, 0.3) 50%, transparent 100%)',
          'border-left': '6px solid #4b5563',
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