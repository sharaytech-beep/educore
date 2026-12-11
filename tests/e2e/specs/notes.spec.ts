import { expect, test, type Page } from '@playwright/test';

/**
 * Module 12 : l'enseignant du seed (prof@…) crée un devoir d'Algorithmique 1, ouvre la saisie, saisit une note au
 * clavier (Entrée → étudiant suivant) et une absence, clôt la saisie ; le directeur valide, les notes sont
 * verrouillées et les moyennes de la matière s'affichent. Chaque passage crée sa propre évaluation.
 */
const director = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const teacher = director.replace('directeur@', 'prof@');
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

async function login(page: Page, email: string) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
}

test('devoir saisi par l’enseignant, validé et verrouillé par la direction', async ({ page }) => {
  test.setTimeout(120_000);
  const title = `Devoir e2e ${Date.now()}`;
  await login(page, teacher);
  await page.goto('/notes');
  await page.getByRole('button', { name: 'Nouvelle évaluation' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Nouvelle évaluation' });
  // Classe, puis la matière (les UE n'apparaissent que si la règle a un examen d'UE).
  const klass = dialog.getByLabel('Classe *');
  const target = dialog.getByLabel('Porte sur *');
  await expect(klass.locator('option').nth(1)).toBeAttached({ timeout: 15_000 });
  const classes = await klass
    .locator('option')
    .evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean));
  for (const value of classes) {
    await klass.selectOption(value);
    if ((await target.locator('option', { hasText: 'Algorithmique' }).count()) > 0) break;
  }
  const option = target.locator('option', { hasText: 'Algorithmique' }).first();
  await expect(option).toBeAttached({ timeout: 15_000 });
  await target.selectOption((await option.getAttribute('value'))!);
  await dialog.getByLabel('Intitulé *').fill(title);
  await expect(
    dialog.getByLabel('Composante (règle de calcul) *').locator('option'),
  ).not.toHaveCount(0);
  await expect(dialog.getByLabel('Barème *')).not.toHaveValue('');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(page).toHaveURL(/\/notes\/evaluation\//, { timeout: 15_000 });
  const url = page.url();

  await page.getByRole('button', { name: 'Ouvrir la saisie' }).click();
  const inputs = page.getByRole('textbox', { name: /^Note de / });
  await expect(inputs.first()).toBeVisible({ timeout: 15_000 });
  const count = await inputs.count();
  expect(count).toBeGreaterThan(1);
  await inputs.nth(0).fill('14,5');
  await inputs.nth(0).press('Enter');
  await expect(inputs.nth(1)).toBeFocused();
  await inputs.nth(1).fill('abs');
  await inputs.nth(1).blur();
  await expect(page.getByLabel('Enregistrée')).toHaveCount(2, { timeout: 15_000 });
  // Une note hors barème est refusée sur sa ligne.
  if (count > 2) {
    await inputs.nth(2).fill('25');
    await inputs.nth(2).blur();
    await expect(page.getByText(/dépasse le barème/)).toBeVisible({ timeout: 15_000 });
    await inputs.nth(2).fill('');
    await inputs.nth(2).blur();
  }
  await page.getByRole('button', { name: 'Clore la saisie' }).click();
  await expect(page.getByText('Saisie close', { exact: true })).toBeVisible({ timeout: 15_000 });

  await page.request.post('/api/v1/auth/logout');
  await page.context().clearCookies();
  await login(page, director);
  await page.goto(url);
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Valider les notes' });
  await confirm.getByRole('button', { name: 'Valider et verrouiller' }).click();
  await expect(page.getByText('Validée', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Moyennes de la matière')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel('Verrouillée').first()).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: '14,5' }).first()).toBeVisible();
});
