import { defineConfig, devices } from '@playwright/test'

// I test nel browser girano sulla versione di produzione (build + preview), la stessa che va online.
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.e2e.ts', // così Vitest non li confonde con i suoi test
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173/radici/',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'computer',
      use: {
        ...devices['Desktop Chrome'],
        // microfono finto di Chrome (un suono di prova), già permesso: serve al test del sampler
        permissions: ['microphone'],
        launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
      },
    },
    // Motore di Safari: controlla grafica e tocchi. Su Windows questo WebKit non ha l'audio web.
    { name: 'iphone-safari', use: { ...devices['iPhone 15'] } },
    // Stesso schermo e tocchi dell'iPhone, con il motore Chrome: qui si prova anche l'audio.
    { name: 'iphone-chrome', use: { ...devices['iPhone 15'], browserName: 'chromium' } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/radici/',
    // Mai riusare un server già acceso: servirebbe una build vecchia
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
