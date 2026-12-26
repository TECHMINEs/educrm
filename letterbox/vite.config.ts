import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  root: `${import.meta.dirname}/page`,
  base: './',
  plugins: [react({ jsxImportSource: 'screen-words' })],
  resolve: {
    alias: {
      'screen-words/jsx-runtime': `${import.meta.dirname}/../web/src/lang/jsx-runtime.ts`,
      'screen-words/jsx-dev-runtime': `${import.meta.dirname}/../web/src/lang/jsx-runtime.ts`,
    },
  },
  build: { outDir: '../../dist-letterbox', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0 },
})
