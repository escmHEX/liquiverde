import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { appWorker } from './pwa/build-worker.mjs'

export default defineConfig({
  plugins: [react(), tailwindcss(), appWorker({ maxBytes: 4_500_000 })],
  server: { proxy: { '/api': 'http://127.0.0.1:3186' } },
  build: { sourcemap: 'hidden', minify: 'esbuild' },
})
