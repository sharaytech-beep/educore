import { expect, test, type Page } from '@playwright/test';

/**
 * Module 09 : l'enseignant du seed déclare ses heures, la direction déclare celles d'une vacataire, valide le tout,
 * puis établit l'état de vacation de la vacataire (taux × heures, en FCFA).
 */
const director = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const teacher = process.env.E2E_TEACHER_EMAIL ?? 'prof@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

async function login(page: Page, email: string) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
}

async function declare(page: Page, course: string, duration: string) {
  await page.getByRole('button', { name: 'Déclarer des heures' }).click();
  const dialog = page.getByRole('dialog');
  const option = dialog.locator('option', { hasText: course }).first();
  await expect(option).toBeAttached({ timeout: 15_000 });
  await dialog.getByLabel('Cours *').selectOption((await option.getAttribute('value'))!);
  await dialog.getByLabel('Durée (h:min) *').fill(duration);
  await dialog.getByRole('button', { name: 'Déclarer' }).click();
  await expect(page.getByText('Heures déclarées : elles attendent la validation.')).toBeVisible({
    timeout: 15_000,
  });
}

test('déclaration, validation des heures et état de vacation', async ({ browser }) => {
  test.setTimeout(120_000);

  // L'enseignant ne voit que ses cours et déclare 2 h.
  const prof = await (await browser.newContext()).newPage();
  await login(prof, teacher);
  await prof.goto('/enseignants');
  await expect(prof.getByRole('cell', { name: /Dr Ousmane Sy/ })).toBeVisible({ timeout: 15_000 });
  await expect(prof.getByText('Mariama Ba')).toHaveCount(0);
  await prof.goto('/enseignants/heures');
  await declare(prof, 'Algorithmique', '02:00');

  // La direction déclare 1 h 30 pour la vacataire, puis valide les heures en attente.
  const page = await (await browser.newContext()).newPage();
  await login(page, director);
  await page.goto('/enseignants/heures');
  await declare(page, 'Mariama Ba', '01:30');
  const rows = page.getByRole('row').filter({ has: page.getByText('À valider') });
  await expect(rows.first()).toBeVisible({ timeout: 15_000 });
  for (const name of ['Dr Ousmane Sy', 'Mariama Ba']) {
    await rows.filter({ hasText: name }).first().getByLabel('Sélectionner la ligne').check();
  }
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Valider', exact: true }).click();
  await expect(page.getByText(/2 déclaration\(s\) validée\(s\)/)).toBeVisible({ timeout: 15_000 });

  // État de vacation du mois en cours pour la vacataire : 1 h 30 au moins, au taux de 8 000 FCFA.
  await page.goto('/enseignants/vacations');
  await page.getByRole('button', { name: 'Nouvel état de vacation' }).click();
  const dialog = page.getByRole('dialog');
  const option = dialog.locator('option', { hasText: 'Ba Mariama' }).first();
  await expect(option).toBeAttached({ timeout: 15_000 });
  await dialog.getByLabel('Enseignant *').selectOption((await option.getAttribute('value'))!);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Dakar' });
  await dialog.getByLabel('Du *').fill(`${today.slice(0, 8)}01`);
  await dialog.getByLabel('Au *').fill(today);
  await dialog.getByRole('button', { name: 'Calculer' }).click();
  await expect(dialog.getByText(/Total :/)).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByText(/8\s000\sFCFA/).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Valider l’état' }).click();
  await expect(page.getByText(/État VAC-\d{4}-\d{5} validé\./)).toBeVisible({ timeout: 15_000 });
});
