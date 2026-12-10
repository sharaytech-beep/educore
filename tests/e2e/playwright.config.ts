import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout (scénarios d'acceptation du PRD §15, au fil des modules).
 * Prérequis : `pnpm dev` lancé (web :3000, API :4000), ou E2E_BASE_URL pointant vers un environnement de recette.
 */
export default defineConfig({
  testDir: './specs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    locale: 'fr-SN',
    timezoneId: 'Africa/Dakar',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
