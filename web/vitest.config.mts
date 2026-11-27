import { defineConfig } from 'vitest/config'
import path from 'node:path'
import { config } from 'dotenv'

config({ path: '.env.local', quiet: true })

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    globalSetup: ['tests/setup/global.ts'],
    // db tests truncate shared tables: run everything serially in one fork
    pool: 'forks',
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: { DATABASE_URL: process.env.DATABASE_URL_TEST ?? '' },
  },
})
