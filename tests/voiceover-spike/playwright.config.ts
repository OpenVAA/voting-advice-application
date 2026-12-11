import { devices, defineConfig } from '@playwright/test';
import { screenReaderConfig } from '@guidepup/playwright';

export default defineConfig({
  ...screenReaderConfig,
  testDir: '.',
  testMatch: /\.spec\.ts$/,
  reportSlowTests: null,
  timeout: 3 * 60 * 1000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'retain-on-failure', video: 'retain-on-failure' },
  projects: [{ name: 'webkit', use: { ...devices['Desktop Safari'], headless: false } }]
});
