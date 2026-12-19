import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // L'app vive su https://<utente>.github.io/radici/
  base: '/radici/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Icone generate da public/icon.svg (vedi pwa-assets.config.ts)
      pwaAssets: { config: true, overrideManifestIcons: true },
      manifest: {
        name: 'Radici',
        short_name: 'Radici',
        description: 'Crea beat reggae, dancehall, reggaeton e rap con i colori del Sud.',
        lang: 'it',
        theme_color: '#0E1B2C',
        background_color: '#0E1B2C',
        display: 'standalone',
        orientation: 'any',
      },
      workbox: {
        // Tutto quello che serve per funzionare offline, campioni audio compresi
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,m4a}'],
      },
    }),
  ],
})
