import { expect, test, type Page } from '@playwright/test';

/**
 * Module 14 : le directeur du seed saisit une facture manuelle (brouillon) pour un étudiant, la voit dans la
 * liste et sur l'onglet Finances de la fiche, puis annule le brouillon avec un motif (aucun numéro consommé).
 * Les écrans des grilles, des remises, des tiers payeurs et des réglages s'ouvrent sur la vraie API.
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

test('facture manuelle : brouillon, fiche étudiant, annulation motivée', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, director);
  const students = await page.request.get('/api/v1/students?pageSize=1&sort=lastName');
  const student = (
    (await students.json()) as { data: { id: string; lastName: string; matricule: string }[] }
  ).data[0]!;
  const label = `Frais e2e ${Date.now()}`;

  await page.goto('/finances');
  await expect(page.getByRole('link', { name: 'Factures' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Nouvelle facture' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Nouvelle facture' });
  await dialog.getByLabel('Étudiant *').fill(student.matricule);
  await dialog.getByRole('button', { name: new RegExp(student.matricule) }).click();
  await dialog.getByLabel('Objet').fill(label);
  await dialog.getByLabel('Désignation *').fill('Duplicata de carte');
  await dialog.getByLabel('Prix unitaire (FCFA) *').fill('2500');
  await expect(dialog.getByText('2 500 FCFA')).toBeVisible();
  await dialog.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page).toHaveURL(/\/finances\/factures\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: /Facture \(brouillon\)/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Émettre' })).toBeVisible();

  await page.goto(`/etudiants/${student.id}`);
  await page.getByRole('tab', { name: 'Finances' }).click();
  await expect(page.getByText(label)).toBeVisible({ timeout: 15_000 });
  await page.getByText(label).click();
  await expect(page).toHaveURL(/\/finances\/factures\//);

  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  const cancel = page.getByRole('dialog').filter({ hasText: 'Annuler le brouillon' });
  await cancel.getByLabel('Motif *').fill('Saisie de test e2e');
  await cancel.getByRole('button', { name: 'Annuler la facture' }).click();
  await expect(page.getByText('Annulée : Saisie de test e2e')).toBeVisible({ timeout: 15_000 });
});

test('grilles, remises, tiers payeurs et réglages', async ({ page }) => {
  await login(page, director);
  await page.goto('/finances/grilles');
  await expect(page.getByLabel('Année académique')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Nouvelle grille' })).toBeVisible();
  await page.goto('/finances/remises');
  await expect(page.getByLabel('Statut')).toHaveValue('pending', { timeout: 15_000 });
  await page.goto('/finances/tiers-payeurs');
  await expect(page.getByRole('button', { name: 'Nouveau tiers payeur' })).toBeVisible({
    timeout: 15_000,
  });
  await page.goto('/finances/reglages');
  await expect(page.getByRole('heading', { name: 'Types de frais' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('cell', { name: 'SCOLARITE', exact: true })).toBeVisible();
});
