import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// base './' : l'app fonctionne quel que soit le sous-dossier (GitHub Pages sert /<nom-du-dépôt>/).
// VITE_CHANNEL=staging construit la version de test, publiée sous /staging/.
const staging = process.env.VITE_CHANNEL === 'staging'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: staging ? 'OPTCG Collection (test)' : 'OPTCG Collection',
        short_name: staging ? 'OPTCG test' : 'OPTCG',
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
        // Moteur OCR du scan (~15 Mo au total) : téléchargé seulement si on ouvre le scanner.
        globIgnores: ['ocr/**'],
        // L'app normale ne doit jamais répondre à la place de la version de test.
        navigateFallbackDenylist: [/\/staging\//],
        cacheId: staging ? 'optcg-staging' : 'optcg',
        runtimeCaching: [
          {
            // Base de cartes : on sert la copie locale tout de suite, et on la rafraîchit en arrière-plan.
            urlPattern: /\/data\/[^/]+\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: staging ? 'staging-cards-data' : 'cards-data' },
          },
          {
            // Historique des prix (onglet Marché) : un fichier par extension, chargé à l'ouverture d'une carte.
            urlPattern: /\/data\/market-history\/[^/]+\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: staging ? 'staging-market-history' : 'market-history', expiration: { maxEntries: 200 } },
          },
          {
            // Scan de cartes : moteur OCR et modèle, gardés après la première ouverture du scanner.
            urlPattern: /\/ocr\/[^/]+$/,
            handler: 'CacheFirst',
            options: { cacheName: staging ? 'staging-ocr' : 'ocr', expiration: { maxEntries: 10 } },
          },
          {
            // Images des cartes : téléchargées une fois, puis gardées pour l'usage hors ligne.
            urlPattern: /\/cards\/[^/]+\.webp$/,
            handler: 'CacheFirst',
            options: {
              cacheName: staging ? 'staging-card-images' : 'card-images',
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
