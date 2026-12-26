import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  root: `${import.meta.dirname}/page`,
  base: './',
  plugins: [react()],
  build: { outDir: '../../dist-letterbox', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0 },
})
