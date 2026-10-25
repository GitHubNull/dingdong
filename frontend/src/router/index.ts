import { createRouter, createWebHashHistory } from 'vue-router'
import MainView from '@/views/MainView.vue'

console.log('🔧 Setting up router with hash history...')

const router = createRouter({
  history: createWebHashHistory(), // 强制使用hash模式
  routes: [
    {
      path: '/',
      name: 'main',
      component: MainView
    }
  ]
})

// 添加路由调试
router.beforeEach((to, from, next) => {
  console.log('🔧 Router navigating from', from.path, 'to', to.path)
  next()
})

router.afterEach((to) => {
  console.log('🔧 Router navigation completed to', to.path)
})

export default router