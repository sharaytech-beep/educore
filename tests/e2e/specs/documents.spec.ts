import { expect, test } from '@playwright/test';

/**
 * Module 08 : la scolarité délivre un certificat de scolarité depuis la fiche d'un étudiant du seed, le retrouve au
 * registre, puis n'importe qui vérifie son authenticité sur la page publique, sans voir de donnée personnelle.
 */
const email = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

test('la scolarité délivre un certificat et la page publique le vérifie', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

  await page.goto('/etudiants');
  await page.getByPlaceholder('Nom, matricule, téléphone ou e-mail…').fill('Aminata');
  await page.getByRole('cell', { name: /NDIAYE Aminata/ }).click();
  await expect(page.getByRole('heading', { name: 'NDIAYE Aminata' })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('tab', { name: 'Documents émis' }).click();
  await page.getByRole('button', { name: 'Délivrer un document' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Document *').selectOption('students.school_certificate');
  await dialog.getByLabel('Motif (facultatif)').fill('Demande de bourse');
  const popup = page.waitForEvent('popup');
  await dialog.getByRole('button', { name: 'Émettre le document' }).click();
  await expect(
    page.getByText(/Certificat de scolarité émis\(e\) : n° DOC-\d{4}-\d{6}/),
  ).toBeVisible({
    timeout: 30_000,
  });
  await (await popup).close();
  const number = (
    await page
      .getByRole('cell', { name: /^DOC-\d{4}-\d{6}$/ })
      .first()
      .innerText()
  ).trim();

  // Le registre le montre ; on lit son lien de vérification par l'API (même session).
  const list = await page.request.get(`/api/v1/documents?q=${number}`);
  const doc = (await list.json()).data[0] as { verificationUrl: string; holderName: string };
  expect(doc.holderName).toBe('NDIAYE Aminata');
  const code = doc.verificationUrl.split('/').pop()!;

  // Page publique, sans session.
  const visitor = await browser.newContext();
  const pub = await visitor.newPage();
  await pub.goto(`/verifier/${code}`);
  await expect(pub.getByText('Document authentique et valide')).toBeVisible({ timeout: 15_000 });
  await expect(pub.getByText(number)).toBeVisible();
  await expect(pub.getByText('N***** A******')).toBeVisible();
  await expect(pub.getByText('Aminata')).toHaveCount(0);
  await pub.goto('/verifier/ABCDEFGHJKMNPQRSTUVW');
  await expect(pub.getByText('Document introuvable')).toBeVisible({ timeout: 15_000 });
  await visitor.close();
});
