const params = new URLSearchParams(window.location.search)

if (params.get('splash') === '1') {
  document.documentElement.dataset.splashWindow = 'true'
  void Promise.all([
    import('vue'),
    import('./components/startup/SplashWindowApp.vue'),
    import('./i18n'),
    import('./styles/fonts.css')
  ]).then(([{ createApp }, { default: SplashWindowApp }, { i18n, setLocale }]) => {
    setLocale(params.get('lang') === 'en-US' ? 'en-US' : 'zh-CN')
    createApp(SplashWindowApp).use(i18n).mount('#app')
  }).catch((error) => console.error('Splash window failed to load', error))
} else {
  void import('./bootstrap')
}
