import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL('../dashboard/assets', import.meta.url)),
    emptyOutDir: false,
    copyPublicDir: false,
    lib: {
      entry: fileURLToPath(new URL('./src/bridge/standalone.ts', import.meta.url)),
      formats: ['iife'],
      name: 'VDBridgeBundle',
      fileName: () => 'vd-bridge.js',
    },
  },
})
