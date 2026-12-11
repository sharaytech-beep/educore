import { expect, test, type Page } from '@playwright/test';

/**
 * Module 16 — communication : publication d'une annonce à l'établissement (visible dans la liste et le détail),
 * modèle de message personnalisé avec aperçu puis retour au modèle par défaut, journal des envois, réglages et
 * préférences de notification dans « Mon compte ».
 */
const director = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

async function login(page: Page) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(director);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
}

test('annonce publiée à l’établissement, puis retirée avec un motif', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);
  await page.getByRole('link', { name: 'Communication' }).first().click();
  await expect(page).toHaveURL(/\/communication$/);

  const title = `Réunion e2e ${Date.now()}`;
  await page.getByRole('button', { name: 'Nouvelle annonce' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Nouvelle annonce' });
  await dialog.getByLabel('Titre *').fill(title);
  await dialog.getByLabel('Message *').fill('Réunion générale samedi à 10 h.');
  await expect(dialog.getByLabel('Portée *')).toHaveValue('institution');
  await dialog.getByRole('button', { name: 'Publier' }).click();

  await expect(page).toHaveURL(/\/communication\/annonces\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('Tout l’établissement')).toBeVisible();

  await page.getByRole('button', { name: 'Retirer' }).click();
  const confirm = page.getByRole('dialog').filter({ hasText: 'Retirer l’annonce' });
  await confirm.getByLabel('Motif du retrait *').fill('Réunion reportée.');
  await confirm.getByRole('button', { name: 'Retirer' }).click();
  await expect(page.getByText('Retirée : Réunion reportée.')).toBeVisible({ timeout: 15_000 });
});

test('modèle de message : aperçu, variable inconnue signalée, enregistrement et retour au défaut', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await login(page);
  await page.goto('/communication/modeles');
  await page.getByRole('button', { name: /Paiement reçu/ }).click();
  await expect(page.getByRole('heading', { name: 'Paiement reçu' })).toBeVisible();

  const body = page.getByLabel('Message *');
  await body.fill('Merci {{prenom}}, {{montant}} FCFA reçus. {{oups}}');
  await expect(page.getByText('Variable(s) inconnue(s) pour cet événement')).toBeVisible({
    timeout: 10_000,
  });
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Variable(s) inconnue(s) : {{oups}}.')).toBeVisible();

  await body.fill('Merci {{prenom}}, {{montant}} FCFA reçus.');
  await expect(page.getByText('Merci Awa, 200 000 FCFA reçus.')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Modèle enregistré.')).toBeVisible();

  await page.getByRole('button', { name: 'Modèle par défaut' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Rétablir' }).click();
  await expect(page.getByText('Modèle par défaut rétabli.')).toBeVisible();
  await expect(body).toHaveValue(/Reçu \{\{reference\}\}/);
});

test('journal des envois, réglages et préférences', async ({ page }) => {
  await login(page);
  await page.goto('/communication/envois');
  await expect(page.getByRole('heading', { name: 'Communication' })).toBeVisible();
  await expect(page.getByLabel('Statut')).toBeVisible();

  await page.goto('/communication/reglages');
  await expect(page.getByText('Canaux d’envoi')).toBeVisible();
  await expect(page.getByText(/SMS — (disponible|non configuré)/)).toBeVisible();

  await page.goto('/mon-compte');
  await expect(page.getByText('Choisissez comment être prévenu.', { exact: false })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('switch', { name: /Paiement en retard/ }).first()).toBeDisabled();
});
