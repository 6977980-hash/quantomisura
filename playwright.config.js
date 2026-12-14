// @ts-check
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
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
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /server\.spec\.js/ },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
  ],
});
