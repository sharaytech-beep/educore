import { expect, test } from '@playwright/test';

/**
 * Module 05 (prompt 05, « Tests ») : connexion → tableau de bord, sur les données du seed de développement
 * (`pnpm db:seed`). Compte : E2E_DIRECTOR_EMAIL / E2E_DIRECTOR_PASSWORD, par défaut le directeur de l'Institut A.
 */
const email = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

test('le directeur se connecte et voit son tableau de bord réel', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();

  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Bonjour|Bonsoir/);
  // Cartes du module 18, lues en base.
  await expect(page.getByText('Effectif total', { exact: true }).first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('button', { name: 'Personnaliser' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Calendrier de l’année' })).toBeVisible();

  // Menu généré selon les permissions, recherche globale et cloche branchées.
  const nav = page.getByRole('complementary', { name: 'Navigation principale' });
  await expect(nav.getByRole('link', { name: 'Établissement' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Rechercher' }).fill('salle');
  await expect(page.getByRole('option', { name: /Salle 101/ }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Notifications/ })).toBeVisible();
});

test('le directeur ouvre la liste des utilisateurs et la fiche d’un rôle', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

  await page
    .getByRole('complementary', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Utilisateurs' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Utilisateurs' })).toBeVisible();
  await expect(page.getByRole('table').getByText(email)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exporter (Excel)' })).toBeVisible();

  await page.getByRole('link', { name: 'Rôles et permissions' }).first().click();
  await page.getByRole('main').getByRole('link', { name: 'Enseignant', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Enseignant' })).toBeVisible();
  await expect(page.getByText('Saisir : notes')).toBeVisible();
});
