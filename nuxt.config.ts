import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  modules: [
    '@pinia/nuxt',
    'pinia-plugin-persistedstate/nuxt',
  ],
  piniaPluginPersistedstate: {
    storage: 'localStorage',
  },
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  app: {
    head: {
      title: 'An Cường • Bốc Thăm May Mắn Tất Niên',
      htmlAttrs: { lang: 'vi' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
      link: [
        { rel: 'icon', type: 'image/webp', href: '/logo.webp' },
      ],
    },
  },
  runtimeConfig: {
    googleSheetId: '1UP1LkgVHmw7lWUffQuueVqrMSmHQD6vRGIjoYd1uqkQ',
    googleSheetGid: '0',
    adminPin: '2026',
    sessionSecret: 'ancuong-yep-default-hmac-secret-change-in-prod-2026',
  },
  routeRules: {
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
      },
    },
  },
})
