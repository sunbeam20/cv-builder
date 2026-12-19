import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Link previews need absolute URLs, so index.html uses %SITE_URL%. The deploy
 * workflow sets SITE_URL to the Pages URL; other builds default to the live site.
 */
const SITE_URL = (process.env.SITE_URL || 'https://sunbeam20.github.io/cv-builder').replace(/\/+$/, '')

const siteUrl = (): Plugin => ({
  name: 'site-url',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replaceAll('%SITE_URL%', SITE_URL),
  },
})

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves this repo under /cv-builder/; the deploy workflow sets
  // BASE_PATH. Local dev and root-domain hosts stay at '/'.
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss(), siteUrl()],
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
