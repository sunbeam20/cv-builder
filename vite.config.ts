import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves this repo under /cv-builder/; the deploy workflow sets
  // BASE_PATH. Local dev and root-domain hosts stay at '/'.
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // The first render in the heavier UI files can pass 5s on a loaded or small
    // CI runner; a timeout there is load, not a failure.
    testTimeout: 20_000,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
