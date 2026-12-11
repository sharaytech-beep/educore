import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout (scénarios d'acceptation du PRD §15, au fil des modules).
 * Prérequis : `pnpm dev` lancé (web :3000, API :4000), ou E2E_BASE_URL pointant vers un environnement de recette.
 */
export default defineConfig({
  testDir: './specs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Une relance : sous Windows, les connexions locales subissent parfois un gel d'environ 10 s sous charge parallèle
  // (constaté hors de l'application). Un échec qui se répète deux fois reste un échec.
  retries: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    locale: 'fr-SN',
    timezoneId: 'Africa/Dakar',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
