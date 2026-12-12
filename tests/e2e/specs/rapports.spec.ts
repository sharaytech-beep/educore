import { expect, test } from '@playwright/test';

/**
 * Module 18 : rapports et comparatifs sur les données du seed de développement (`pnpm db:seed`).
 * Compte : E2E_DIRECTOR_EMAIL / E2E_DIRECTOR_PASSWORD, par défaut le directeur de l'Institut A.
 */
const email = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

test('le directeur ouvre le rapport administratif, filtre et voit les indicateurs', async ({
  page,
}) => {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

  await page
    .getByRole('complementary', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Rapports' })
    .click();
  await expect(page).toHaveURL(/\/rapports\/administratif/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Rapports' })).toBeVisible();
  await expect(page.getByText('Effectif total', { exact: true }).first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText(/Données lues en base/)).toBeVisible();

  // Un filtre de période est conservé dans l'adresse.
  await page.getByLabel('Du').fill('2026-10-01');
  await expect(page).toHaveURL(/du=2026-10-01/);
  await expect(page.getByText(/du 01\/10\/2026/)).toBeVisible({ timeout: 15_000 });

  await page.getByRole('link', { name: 'Comparatifs annuels' }).click();
  await expect(page).toHaveURL(/\/rapports\/comparatifs/);
});
