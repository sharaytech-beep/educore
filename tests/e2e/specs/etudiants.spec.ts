import { expect, test } from '@playwright/test';

/**
 * Module 07 : sur les données du seed (12 étudiants en GL L1 groupe A), la scolarité retrouve un étudiant, crée un
 * dossier inscrit (matricule attribué), puis lui ajoute un tuteur. Rejouable : chaque passage crée un nom unique.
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

test('la scolarité retrouve un étudiant et ouvre sa fiche', async ({ page }) => {
  await page
    .getByRole('complementary', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Étudiants', exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Étudiants' })).toBeVisible();
  await page.getByPlaceholder('Nom, matricule, téléphone ou e-mail…').fill('Aminata');
  await page.getByRole('cell', { name: /NDIAYE Aminata/ }).click();
  await expect(page.getByRole('heading', { name: 'NDIAYE Aminata' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText('GL L1 groupe A').first()).toBeVisible();
  await page.getByRole('tab', { name: /Tuteurs/ }).click();
  await expect(page.getByText('Suit aussi')).toBeVisible();
});

test('la scolarité crée un dossier inscrit, puis ajoute un tuteur', async ({ page }) => {
  test.setTimeout(90_000);
  const lastName = `Testeur${Date.now().toString().slice(-6)}`;
  await page.goto('/etudiants/nouveau');
  await page.getByLabel('Nom', { exact: true }).fill(lastName);
  await page.getByLabel('Prénom(s)').fill('Coumba');
  await page.getByLabel('Date de naissance').fill('2006-01-15');
  await page.getByLabel('Sexe').selectOption('F');
  await page.getByRole('button', { name: 'Suivant' }).click();
  await page.getByLabel('Dernier diplôme').fill('Baccalauréat');
  await page.getByRole('button', { name: 'Suivant' }).click();

  await page.getByLabel('Formation').selectOption({ label: 'Licence Génie logiciel (Licence)' });
  await page.getByLabel('Niveau').selectOption({ index: 1 });
  await page.getByLabel('Classe').selectOption({ index: 1 });
  await expect(page.getByLabel('Classe')).toContainText('GL L1 groupe A');
  await page.getByRole('button', { name: 'Créer le dossier' }).click();

  await expect(page.getByText(/Dossier créé : matricule ETU\d+/)).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole('heading', { name: `${lastName.toUpperCase()} Coumba` }),
  ).toBeVisible();
  await expect(page.getByText('Actif').first()).toBeVisible();

  await page.getByRole('tab', { name: /Tuteurs/ }).click();
  await page.getByRole('button', { name: 'Ajouter un tuteur' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Prénom(s)').fill('Astou');
  await dialog.getByLabel('Téléphone').fill('+221 77 000 11 22');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByText('Tuteur ajouté.')).toBeVisible();
  await expect(page.getByText('Principal', { exact: true })).toBeVisible();
});
