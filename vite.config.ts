import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// base './' : l'app fonctionne quel que soit le sous-dossier (GitHub Pages sert /<nom-du-dépôt>/).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'OPTCG Collection',
        short_name: 'OPTCG',
        description: 'Collection et complétion de decks One Piece Card Game',
        lang: 'fr',
        theme_color: '#0f1115',
        background_color: '#0f1115',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        runtimeCaching: [
          {
            // Base de cartes : on sert la copie locale tout de suite, et on la rafraîchit en arrière-plan.
            urlPattern: /\/data\/cards\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'cards-data' },
          },
          {
            // Images officielles : téléchargées une fois, puis gardées pour l'usage hors ligne.
            urlPattern: /^https:\/\/en\.onepiece-cardgame\.com\/images\/cardlist\/card\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'card-images',
              expiration: { maxEntries: 5000, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
})
