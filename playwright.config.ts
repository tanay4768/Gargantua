import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  workers: 4,
  use: { channel: 'msedge', baseURL: 'http://localhost:5198' },
  webServer: {
    // Test the built site: it is what visitors get, and it can run beside the dev server.
    command: 'npm run build && npx vite preview --port 5198 --strictPort',
    url: 'http://localhost:5198',
    reuseExistingServer: false,
  },
});
