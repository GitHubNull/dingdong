import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'
import { webDebugBootstrap } from './vite.web-debug'

export default defineConfig({
  base: './', // Tauri 使用相对路径加载内嵌资源
  plugins: [vue(), webDebugBootstrap()],
  clearScreen: false,
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    },
    // dingdong-ui 以源码发布，强制与主应用共用同一份 vue/vue-i18n 实例
    dedupe: ['vue', 'vue-i18n']
  },
  server: {
    host: 'localhost',
    port: 1420,
    strictPort: true,
    // legalDocs.ts 以 ?raw 读取仓库根 LICENSE / DISCLAIMER*；仅放开 dev 服务，生产构建直接内联
    fs: { allow: ['..'] }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        format: 'es', // Tauri WebView 使用 ES 模块
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]'
      },
    },
    target: 'esnext',
    minify: 'esbuild',
    sourcemap: process.env.NODE_ENV === 'development',
    // 桌面端单 chunk 全部内嵌进二进制（约 3.9 MB，含 CodeMirror/图标等），Vite 面向 Web 的 500 kB 默认阈值不适用
    chunkSizeWarningLimit: 4200
  },
  // 优化依赖处理
  optimizeDeps: {
    include: ['vue', 'vue-router', 'pinia'],
    // 源码发布的组件库不做预打包（含 import.meta.glob 与 .vue SFC）
    exclude: ['dingdong-ui']
  }
})