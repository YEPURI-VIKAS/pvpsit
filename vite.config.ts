import { copyFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const spaFallbackPlugin = () => ({
  name: 'gh-pages-spa-fallback',
  closeBundle() {
    if (!process.env.GITHUB_ACTIONS) return
    const indexFile = resolve(__dirname, 'dist/index.html')
    const notFoundFile = resolve(__dirname, 'dist/404.html')
    if (existsSync(indexFile)) {
      copyFileSync(indexFile, notFoundFile)
    }
  },
})

export default defineConfig({
  base: process.env.VITE_BASE_PATH || (process.env.GITHUB_ACTIONS ? '/pvpsit/' : '/'),
  plugins: [react(), tailwindcss(), spaFallbackPlugin()],
  server: {
    allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app', '.ngrok.io'],
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true
      },
      '/ws': {
        target: 'ws://localhost:8080',
        ws: true
      }
    }
  }
})
