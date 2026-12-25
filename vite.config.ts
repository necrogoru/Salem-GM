import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

const ssrBuild = process.argv.includes('--ssr')

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools()
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  build: {
    copyPublicDir: !ssrBuild,
    rolldownOptions: ssrBuild
      ? {
        input: fileURLToPath(new URL('./src/render.ts', import.meta.url)),
        output: {
          entryFileNames: 'entry-server.js'
        }
      }
      : {
        input: {
          main: fileURLToPath(new URL('./index.html', import.meta.url)),
          es: fileURLToPath(new URL('./es/index.html', import.meta.url)),
          de: fileURLToPath(new URL('./de/index.html', import.meta.url))
        }
      }
  }
})
