import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Il disegno ha già lo sfondo blu: niente bordi bianchi sulle icone di iPhone e Android.
const sfondo = { background: '#0E1B2C' }

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: sfondo },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: sfondo },
  },
  images: ['public/icon.svg'],
})
