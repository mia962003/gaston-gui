import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    // Makes Gaston installable from Safari (Partager > Sur l'écran d'accueil) and work offline.
    // New versions install themselves the next time the app is opened.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Gaston',
        short_name: 'Gaston',
        description: 'Du vrai français, tes mots, quelques minutes par jour.',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#F0F3FB',
        theme_color: '#F0F3FB',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['dict/**'],
        // daily reminder notifications (public/push-sw.js)
        importScripts: ['push-sw.js'],
        // dictionary files are downloaded when a word is looked up, then kept for offline use
        runtimeCaching: [{ urlPattern: /\/dict\/.*\.json$/, handler: 'StaleWhileRevalidate', options: { cacheName: 'dictionnaire', expiration: { maxEntries: 1500 } } }],
      },
    }),
  ],
})
