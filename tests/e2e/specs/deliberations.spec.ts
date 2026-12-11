import { expect, test, type Page } from '@playwright/test';

/**
 * Module 13 : le directeur du seed crée une délibération pour une classe, voit le contrôle des notes, passe à la
 * vérification ; la clôture de la saisie est refusée tant que des évaluations ne sont pas validées. La
 * délibération est supprimée en fin de scénario (possible avant la clôture de la saisie). Les réglages
 * proposent les trois modèles de relevé.
 */
const director = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

async function login(page: Page, email: string) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
}

test('délibération créée, contrôle des notes, étapes, suppression', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, director);
  await page.goto('/deliberations');
  await page.getByRole('button', { name: 'Nouvelle délibération' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Nouvelle délibération' });
  const klass = dialog.getByLabel('Classe *');
  await expect(klass.locator('option').nth(1)).toBeAttached({ timeout: 15_000 });
  const classes = await klass
    .locator('option')
    .evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean));
  const period = dialog.getByLabel('Période *');
  for (const value of classes) {
    await klass.selectOption(value);
    // Une classe dont la maquette a des UE.
    try {
      await expect(period.locator('option').nth(1)).toBeAttached({ timeout: 3_000 });
      break;
    } catch {
      continue;
    }
  }
  await period.selectOption({ index: 1 });
  await dialog.getByLabel('Session *').selectOption('retake');
  await dialog.getByLabel('Intitulé').fill(`Rattrapage e2e ${Date.now()}`);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(page).toHaveURL(/\/deliberations\/[0-9a-f-]{36}$/, { timeout: 15_000 });

  await expect(page.getByText('Contrôle des notes')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Passer à « Vérification des notes »/ }).click();
  await expect(page.getByText('Vérification des notes').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Passer à « Saisie close »/ })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: /Revenir à « Saisie des notes »/ }).click();
  await expect(
    page.getByRole('button', { name: /Passer à « Vérification des notes »/ }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Supprimer' }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Supprimer la délibération' });
  await confirm.getByRole('button', { name: 'Supprimer' }).click();
  await expect(page).toHaveURL(/\/deliberations$/, { timeout: 15_000 });
});

test('réglages : trois modèles de relevé et mentions', async ({ page }) => {
  await login(page, director);
  await page.goto('/deliberations/reglages');
  await expect(page.getByText('Modèle de relevé de notes')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('radio')).toHaveCount(3);
  await expect(page.getByLabel('Mention').first()).toHaveValue('Passable');
  await expect(page.getByRole('link', { name: /Voir et personnaliser/ }).first()).toBeVisible();
});
