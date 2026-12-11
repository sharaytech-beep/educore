import { expect, test, type Page } from '@playwright/test';

/**
 * Module 06 : parcours du candidat sur /candidater/institut-a (seed : campagne ouverte, pièces CNI, BAC, PHOTO,
 * compte candidat@institut-a.test), puis dossier visible de la scolarité. Rejouable : un dossier déjà déposé par
 * un passage précédent est retiré avant d'en commencer un nouveau.
 */
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

async function openFreshApplication(page: Page) {
  const start = page.getByRole('button', { name: /Commencer un dossier/ });
  const existing = page.getByRole('button', { name: /Admissions .* Licence 1/ });
  await expect(start.or(existing).first()).toBeVisible({ timeout: 15_000 });
  if (await start.isVisible()) return start.click();
  await existing.first().click();
  const withdraw = page.getByRole('button', { name: 'Retirer mon dossier' });
  const stepper = page.getByRole('list', { name: 'Étapes' });
  await expect(withdraw.or(stepper)).toBeVisible();
  if (await stepper.isVisible()) return;
  await withdraw.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retirer' }).click();
  await expect(page.getByText('Votre dossier a été retiré.')).toBeVisible();
  await page.getByRole('button', { name: 'Mes dossiers' }).click();
  await page.getByRole('button', { name: /Commencer un dossier/ }).click();
}

test('un candidat constitue et dépose son dossier, la scolarité le retrouve', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/candidater/institut-a');
  await expect(page.getByText('Campagnes ouvertes')).toBeVisible();
  await page.getByRole('button', { name: 'J’ai déjà un compte' }).click();
  await page.getByLabel('Adresse e-mail').fill('candidat@institut-a.test');
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Me connecter' }).click();
  await expect(page.getByText('Mes dossiers')).toBeVisible({ timeout: 15_000 });

  await openFreshApplication(page);
  await page.getByRole('radio', { name: /Licence Génie logiciel/ }).check();
  await page.getByRole('button', { name: 'Enregistrer et continuer' }).click();

  await page.getByLabel('Date de naissance *').fill('2006-05-02');
  await page.getByLabel('Lieu de naissance *').fill('Kaolack');
  await page.getByLabel('Sexe *').selectOption('F');
  await page.getByLabel('Nationalité *').fill('Sénégalaise');
  await page.getByLabel('Téléphone *').fill('+221 77 123 45 67');
  await page.getByRole('button', { name: 'Enregistrer et continuer' }).click();

  await page.getByLabel('Dernier diplôme obtenu *').fill('Baccalauréat');
  await page.getByLabel('Année d’obtention *').fill('2025');
  await page.getByLabel('Établissement précédent *').fill('Lycée Valdiodio Ndiaye');
  await page.getByRole('button', { name: 'Enregistrer et continuer' }).click();

  const files: [RegExp, string, Buffer, string][] = [
    [/Pièce d’identité/, 'cni.pdf', PDF, 'application/pdf'],
    [/Relevé de notes/, 'bac.pdf', PDF, 'application/pdf'],
    [/Photo d’identité/, 'photo.png', PNG, 'image/png'],
  ];
  for (const [label, name, buffer, mimeType] of files) {
    const row = page.getByRole('listitem').filter({ hasText: label });
    const chooser = page.waitForEvent('filechooser');
    await row.getByRole('button', { name: /Ajouter|Remplacer/ }).click();
    await (await chooser).setFiles({ name, mimeType, buffer });
    await expect(row.getByText(name)).toBeVisible({ timeout: 20_000 });
  }
  await page.getByRole('button', { name: 'Enregistrer et continuer' }).click();
  await page.getByRole('button', { name: 'Déposer mon dossier' }).click();
  await expect(page.getByText('En attente de paiement').first()).toBeVisible({ timeout: 15_000 });
  const reference = await page
    .getByText(/Dossier CAND-\d{4}-\d{5}/)
    .first()
    .textContent();
  const number = reference?.match(/CAND-\d{4}-\d{5}/)?.[0];
  expect(number).toBeDefined();

  // La scolarité retrouve le dossier.
  await page.getByRole('button', { name: 'Déconnexion' }).click();
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill('directeur@institut-a.test');
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
  await page.goto('/admissions');
  await page.getByPlaceholder('Nom, e-mail ou numéro de dossier…').fill(number!);
  await page.getByText(number!).click();
  await expect(page.getByRole('heading', { name: /SARR Fatou/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmer les frais' })).toBeVisible();
});
