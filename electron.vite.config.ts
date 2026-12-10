import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'

const stub = resolve('src/renderer/stubs/mediapipe.ts')

export default defineConfig({
  main: {},
  preload: {
    build: { rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } },
  },
  renderer: {
    resolve: { alias: { '@mediapipe/hands': stub, '@mediapipe/face_detection': stub } },
    build: { chunkSizeWarningLimit: 3000 },
  },
})
