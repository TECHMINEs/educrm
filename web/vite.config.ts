import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const revision = (() => {
  try {
    return execSync('git rev-parse --short=7 HEAD', { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
  } catch {
    return 'without Git'
  }
})()

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo',
    /** The office edition is what a real office opens. The training office and the public demo are built apart from it. */
    training = demo || mode === 'training'
  return {
    root: import.meta.dirname,
    base: demo ? './' : '/',
    plugins: [
      react({ jsxImportSource: 'screen-words' }),
      // Nothing of the training office is in the office edition: its file is exchanged for an empty one.
      !training && {
        name: 'office-edition',
        enforce: 'pre' as const,
        resolveId: (id: string) =>
          id.endsWith('/training.tsx') ? `${import.meta.dirname}/src/training-off.tsx` : undefined,
      },
      // Training installs under its own name, so that nobody takes it for the office.
      training && {
        name: 'practice-manifest',
        transformIndexHtml: (html: string) => html.replace('office.webmanifest', 'practice.webmanifest'),
      },
    ],
    resolve: {
      alias: {
        'screen-words/jsx-runtime': `${import.meta.dirname}/src/lang/jsx-runtime.ts`,
        'screen-words/jsx-dev-runtime': `${import.meta.dirname}/src/lang/jsx-runtime.ts`,
      },
    },
    define: { __DEMO__: JSON.stringify(demo), __REVISION__: JSON.stringify(revision) },
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
    build: {
      outDir: demo ? '../dist-demo' : training ? '../dist-training' : '../dist',
      emptyOutDir: true,
      target: 'es2022',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1200,
      rollupOptions: { input: `${import.meta.dirname}/index.html` },
    },
    server: { port: 4610, proxy: { '/api': { target: 'http://127.0.0.1:4600', changeOrigin: false } } },
  }
})
