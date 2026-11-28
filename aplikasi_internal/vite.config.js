import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: false,
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/supabase\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.origin.includes('supabase.co') ||
              url.origin.includes('googleapis.com') ||
              url.origin.includes('script.google.com'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
})
