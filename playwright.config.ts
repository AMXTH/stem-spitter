import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/smoke',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:4173/', launchOptions: { executablePath: process.env.CI ? undefined : '/opt/pw-browsers/chromium' } },
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4173/', reuseExistingServer: true, timeout: 120_000 },
});
