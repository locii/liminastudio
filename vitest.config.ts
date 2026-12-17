import { defineConfig } from 'vitest/config'

// Unit tests for pure renderer/shared logic. No DOM or Electron: anything that
// needs those stays out of *.test.ts files.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
