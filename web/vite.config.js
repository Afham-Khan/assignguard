import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const API = 'http://127.0.0.1:8010'

// changeOrigin stays false: the API must keep seeing Host and Origin as localhost:5180, so Sanctum treats the SPA
// as stateful (SANCTUM_STATEFUL_DOMAINS=localhost:5180) and the session + XSRF cookies are first-party for this origin.
const proxy = { target: API, changeOrigin: false, secure: false }

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5180,
    strictPort: true,
    proxy: { '/api': proxy, '/sanctum': proxy },
  },
  preview: {
    port: 5180,
    strictPort: true,
    proxy: { '/api': proxy, '/sanctum': proxy },
  },
  build: {
    target: ['es2020', 'safari15', 'chrome100', 'edge100', 'firefox100'],
    cssTarget: ['safari15', 'chrome100', 'edge100', 'firefox100'],
  },
})
