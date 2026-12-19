import { defineConfig } from '@playwright/test';

/**
 * E2E multi-context (multi-device-qa skill). The game server runs with MUSIC_FIXTURES=1:
 * offline catalog + generated audio, so the suite needs no network nor Deezer.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: [
    {
      command: 'pnpm -F server dev',
      cwd: '../..',
      url: 'http://localhost:4000/health',
      env: { MUSIC_FIXTURES: '1', PORT: '4000' },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: 'pnpm -F web dev',
      cwd: '../..',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
