import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo'
  return {
    root: import.meta.dirname,
    base: demo ? './' : '/',
    plugins: [react({ jsxImportSource: 'screen-words' })],
    resolve: {
      alias: {
        'screen-words/jsx-runtime': `${import.meta.dirname}/src/lang/jsx-runtime.ts`,
        'screen-words/jsx-dev-runtime': `${import.meta.dirname}/src/lang/jsx-runtime.ts`,
      },
    },
    define: { __DEMO__: JSON.stringify(demo) },
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm', 'screen-words/jsx-runtime', 'screen-words/jsx-dev-runtime'] },
    build: {
      outDir: demo ? '../dist-demo' : '../dist',
      emptyOutDir: true,
      target: 'es2022',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1200,
      rollupOptions: { input: `${import.meta.dirname}/index.html` },
    },
    server: { port: 4610, proxy: { '/api': { target: 'http://127.0.0.1:4600', changeOrigin: false } } },
  }
})
