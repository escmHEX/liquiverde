import { defineConfig } from '@playwright/test'

const port = Number(process.env.WEB_PORT ?? 8180)
export default defineConfig({
  testDir: './frontend/test',
  use: {
    baseURL: 'http://127.0.0.1:' + port,
    browserName: 'chromium',
    locale: 'es-CL',
    channel: process.env.CI ? undefined : 'chrome',
  },
  workers: 2,
  timeout: 30000,
})
