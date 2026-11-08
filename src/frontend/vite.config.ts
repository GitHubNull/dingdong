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
    }
  },
  server: {
    host: 'localhost',
    port: 1420,
    strictPort: true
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
    // 桌面端单 chunk 全部内嵌进二进制（约 2.1 MB），Vite 面向 Web 的 500 kB 默认阈值不适用
    chunkSizeWarningLimit: 2200
  },
  // 优化依赖处理
  optimizeDeps: {
    include: ['vue', 'vue-router', 'pinia']
  }
})