import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const demo = process.env.DEMO === '1'
export default defineConfig({
  root: import.meta.dirname,
  base: demo ? './' : '/',
  plugins: [react()],
  define: { __DEMO__: JSON.stringify(demo) },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  build: { outDir: demo ? '../dist-demo' : '../dist', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, rollupOptions: { input: demo ? ['web/index.html'] : ['web/index.html'] } },
  server: { port: 4610, proxy: { '/api': 'http://127.0.0.1:4600' } },
})
