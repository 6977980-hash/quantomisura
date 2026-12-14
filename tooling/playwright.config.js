// @ts-check
import { defineConfig, devices } from '@playwright/test';

// QM_CONTENT=real runs only content.spec.js (real pages, after tests/bin/env-content.js);
// otherwise every other spec runs against the fixtures.
const REAL = process.env.QM_CONTENT === 'real';

export default defineConfig({
  testDir: 'tests/e2e',
  ...(REAL ? { testMatch: /content\.spec\.js/ } : { testIgnore: /content\.spec\.js/ }),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: process.env.QM_BASE_URL || 'http://localhost:8888',
    trace: 'off',
    launchOptions: process.env.QM_CHROMIUM ? { executablePath: process.env.QM_CHROMIUM } : {},
  },
  projects: [
    // Server-only HTTP checks (no browser rendering) run once, in the desktop project.
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: REAL ? /server\.spec\.js/ : [/server\.spec\.js/, /content\.spec\.js/] },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
  ],
});
