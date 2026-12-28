import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  timeout: 45_000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:5173',
    viewport: { width: 1440, height: 1050 },
    trace: 'retain-on-failure',
  },
  reporter: 'line',
  webServer: [
    {
      command: 'npm run demo:api',
      cwd: '..',
      url: 'http://127.0.0.1:3099/health',
      timeout: 90_000,
      reuseExistingServer: false,
    },
    {
      command: 'npm run start',
      url: 'http://localhost:5173/console-api/config',
      timeout: 60_000,
      reuseExistingServer: false,
      env: {
        API_ORIGIN: 'http://127.0.0.1:3099',
        CONSOLE_ORIGIN: 'http://localhost:5173',
        BILLING_SIMULATOR: 'true',
      },
    },
  ],
});
