import { expect, test } from '@playwright/test';

/**
 * Module 04 : structure académique, sur les données du seed de développement (`pnpm db:seed`) : licence GL,
 * maquette L1 de l'année courante et règle de l'établissement.
 */
const email = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

test.beforeEach(async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
});

test('le directeur parcourt la structure et ouvre la maquette', async ({ page }) => {
  await page
    .getByRole('complementary', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Structure académique' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Structure académique' })).toBeVisible();
  await expect(page.getByText('Licence Génie logiciel').first()).toBeVisible();

  await page.getByRole('link', { name: 'Maquettes' }).click();
  await page.getByRole('link', { name: 'Licence Génie logiciel' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Maquette Licence Génie logiciel',
  );
  await expect(page.getByText('UE11', { exact: true })).toBeVisible();
  await expect(page.getByText('Algorithmique 1')).toBeVisible();
});

test('le simulateur calcule un résultat avec la règle de l’établissement', async ({ page }) => {
  await page.goto('/academique/regles');
  await expect(
    page.getByRole('button', { name: /Proposition IUP-Santé|LMD avec compensation/ }).first(),
  ).toBeVisible();
  // D'autres maquettes peuvent exister (données de démonstration) : on choisit celle du seed.
  const curriculum = page.getByRole('combobox', { name: 'Maquette' });
  const seeded = curriculum.locator('option', { hasText: 'Génie logiciel' }).first();
  await expect(seeded).toBeAttached({ timeout: 15_000 });
  await curriculum.selectOption((await seeded.getAttribute('value'))!);

  const first = page.getByRole('textbox', { name: 'Algorithmique 1 — Contrôle continu' });
  await expect(first).toBeVisible({ timeout: 15_000 });
  await first.fill('14');
  await page.getByRole('textbox', { name: 'Algorithmique 1 — Examen' }).fill('12');
  await page.getByRole('button', { name: 'Calculer' }).click();
  await expect(page.getByText('Décision', { exact: true })).toBeVisible();
});
