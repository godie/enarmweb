import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setupTests.js',
    // e2e/ son specs de Playwright contra prod; vitest no debe ejecutarlas.
    exclude: ['**/node_modules/**', '**/dist/**', '**/.git/**', '**/e2e/**']
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: {
      overlay: false
    }
  }
})
