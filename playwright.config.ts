import { defineConfig, devices } from '@playwright/test';
import path from 'path';

/**
 * Sample Playwright configuration demonstrating integration with PlaywrightOfflineReporter.
 * Generates an all-in-one standalone offline HTML report.
 */
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ['list'],
    [
      path.resolve(__dirname, 'packages/reporter/src/index.ts'),
      {
        mode: 'lightweight',
        screenshotBudget: 1,
        tombstoneMaxSize: '5mb',
        outputFile: 'playwright-report/offline-report.html',
      },
    ],
  ],
  use: {
    trace: 'on',
    screenshot: 'on',
    video: 'on',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
