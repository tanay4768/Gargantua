import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  use: { channel: 'msedge', baseURL: 'http://localhost:5198' },
  webServer: {
    command: 'npm run dev -- --port 5198 --strictPort',
    url: 'http://localhost:5198',
    reuseExistingServer: true,
  },
});
