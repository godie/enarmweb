import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setupTests.js',
    // e2e/ son specs de Playwright contra prod; vitest no debe ejecutarlas.
    exclude: ['**/node_modules/**', '**/dist/**', '**/.git/**', '**/e2e/**']
  },
  resolve: {
    alias: {
      "@materializecss-css": path.resolve(__dirname, "node_modules/@materializecss/materialize/dist/css/materialize.min.css"),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: {
      overlay: false
    }
  }
})
