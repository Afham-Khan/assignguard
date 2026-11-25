import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Unit tests cover pure modules only (no DOM rendering), so the default environment is node.
// A file that needs browser globals opts in with a `// @vitest-environment jsdom` docblock.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.js'],
    environment: 'node',
    restoreMocks: true,
  },
})
