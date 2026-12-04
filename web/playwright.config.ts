import { defineConfig } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { config } from 'dotenv'

config({ path: '.env.local', quiet: true })

const PORT = 3100
const testDb = process.env.DATABASE_URL_TEST ?? ''
const photoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-e2e-photos-'))

// Env server dev: DB uji, mode demo, foto ke folder sementara, OpenWA tidak diset (→ pratinjau).
const serverEnv: Record<string, string> = {}
for (const [k, v] of Object.entries(process.env)) {
  if (v !== undefined && !k.startsWith('OPENWA_')) serverEnv[k] = v
}
Object.assign(serverEnv, { DATABASE_URL: testDb, DEMO_MODE: 'true', PHOTO_DIR: photoDir })

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', locale: 'id-ID', timezoneId: 'Asia/Jakarta' },
  projects: [
    { name: 'mobile', testMatch: /(checkin|tower-mobile|tower-advice|tower-lot|case-study)\.spec\.ts/, use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    { name: 'desktop', testMatch: /(tower(-(panels|guide|advice|lot))?|case-study)\.spec\.ts/, use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npx next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: serverEnv,
  },
})
