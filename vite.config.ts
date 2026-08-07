import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// host: true → écoute sur 0.0.0.0 pour être accessible depuis l'extérieur du
// conteneur Docker. Port fixe 5173 (mappé dans docker-compose.yml).
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'logo.svg'],
      manifest: {
        name: 'Nakaiza — Gestion d\'argent',
        short_name: 'Nakaiza',
        description: 'Budget par poches (enveloppes), cycle mensuel : revenus, dépenses, restrictions.',
        lang: 'fr',
        theme_color: '#2c3140',
        background_color: '#faf7f2',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Précache l'app shell. Les appels Supabase passent par le réseau
        // (NetworkFirst) pour rester à jour tout en tolérant une coupure brève.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-api',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      // Service worker désactivé en dev : évite la génération de dev-dist/
      // (source de conflits de permissions entre Docker/root et le local).
      // La PWA reste pleinement active dans le build de production.
      devOptions: { enabled: false },
    }),
  ],
  server: {
    host: true,
    port: 5173,
    watch: { usePolling: true }, // fiabilise le hot-reload dans Docker (volume monté)
  },
})
