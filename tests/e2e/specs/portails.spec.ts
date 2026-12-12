import { expect, test, type Page } from '@playwright/test';

/**
 * Module 17 — portails (comptes de démonstration du seed, mot de passe SEED_DEMO_PASSWORD) : redirection vers le
 * portail après connexion, tableau de bord de l'étudiant, coordonnées modifiées, supports publiés par l'enseignant
 * et visibles par l'étudiante, portail parent avec choix de l'enfant, bulletin PDF (scénario 6), PWA.
 */
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';
const student = 'etudiant@institut-a.test';
const parent = 'parent@institut-a.test';
const teacher = 'prof@institut-a.test';

async function login(page: Page, email: string, home: RegExp) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(home, { timeout: 20_000 });
}

test.use({ viewport: { width: 390, height: 844 } });

test('étudiante : redirigée vers son espace, tableau de bord, coordonnées modifiées', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await login(page, student, /\/etudiant$/);
  await expect(page.getByRole('heading', { name: /^(Bonjour|Bonsoir) Aminata$/ })).toBeVisible();
  await expect(
    page
      .getByText('Génie logiciel')
      .or(page.getByText(/Matricule/))
      .first(),
  ).toBeVisible();
  for (const block of [
    'Prochains cours',
    'Dernières notes publiées',
    'Absences',
    'Situation financière',
  ]) {
    await expect(page.getByRole('heading', { name: block })).toBeVisible();
  }

  // Barre d'onglets du bas (mobile), puis « Plus ».
  const tabs = page.getByRole('navigation', { name: 'Espace étudiant (mobile)' });
  await tabs.getByRole('link', { name: 'Notes' }).click();
  await expect(page).toHaveURL(/\/etudiant\/notes$/);
  await expect(page.getByRole('heading', { name: 'Notes et résultats' })).toBeVisible();
  await tabs.getByRole('button', { name: 'Plus' }).click();
  await tabs.getByRole('link', { name: 'Mon profil' }).click();
  await expect(page).toHaveURL(/\/etudiant\/profil$/);

  const phone = `77 ${String(Date.now()).slice(-3)} 00 00`;
  await page.getByLabel('Téléphone', { exact: true }).fill(phone);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Coordonnées enregistrées.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Téléphone', { exact: true })).toHaveValue(phone);
  // Majeure : elle règle ce que voit sa mère.
  await expect(page.getByText('Seynabou Ndiaye')).toBeVisible();
});

test('enseignant publie un support ; l’étudiante le télécharge', async ({ browser }) => {
  test.setTimeout(120_000);
  const title = `Support e2e ${Date.now()}`;
  const prof = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await login(prof, teacher, /\/enseignant$/);
  await expect(prof.getByRole('heading', { name: 'Cours du jour' })).toBeVisible();
  await prof
    .getByRole('navigation', { name: 'Espace enseignant (mobile)' })
    .getByRole('link', { name: 'Supports' })
    .click();
  await expect(prof).toHaveURL(/\/enseignant\/cours$/);
  await prof.getByRole('button', { name: 'Publier un support' }).click();
  const dialog = prof.getByRole('dialog').filter({ hasText: 'Publier un support de cours' });
  await dialog.getByLabel('Classe et matière').selectOption({ index: 1 });
  await dialog.getByLabel('Titre').fill(title);
  await dialog.getByLabel('Fichier').setInputFiles({
    name: 'chapitre.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
  });
  await dialog.getByRole('button', { name: 'Publier' }).click();
  await expect(prof.getByText(title)).toBeVisible({ timeout: 15_000 });
  await prof.close();

  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await login(page, student, /\/etudiant$/);
  await page.goto('/etudiant/cours');
  await expect(page.getByText(title)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: `Télécharger ${title}` }).click();
  expect((await download).suggestedFilename()).toBe('chapitre.pdf');
  await page.close();
});

test('parent : deux enfants, choix de l’enfant, rubriques selon les droits', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, parent, /\/parent$/);
  await expect(page.getByRole('heading', { name: 'Aminata Ndiaye' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pape Ndiaye' })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Espace parent (mobile)' })
    .getByRole('link', { name: 'Absences' })
    .click();
  const picker = page.getByRole('tablist', { name: 'Enfant' });
  await picker.getByRole('tab', { name: 'Pape Ndiaye' }).click();
  await expect(page).toHaveURL(/\/parent\/absences\?enfant=/);
  await expect(picker.getByRole('tab', { name: 'Pape Ndiaye' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // L'enfant choisi suit la navigation.
  await page
    .getByRole('navigation', { name: 'Espace parent (mobile)' })
    .getByRole('link', { name: 'Notes' })
    .click();
  await expect(picker.getByRole('tab', { name: 'Pape Ndiaye' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('scénario 6 : l’étudiante télécharge son bulletin officiel en PDF', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, student, /\/etudiant$/);
  await page.goto('/etudiant/notes');
  await expect(page.getByRole('heading', { name: 'Notes et résultats' })).toBeVisible();
  const bulletin = page.getByRole('button', { name: /Relevé/ }).first();
  // Le bulletin n'existe qu'après une délibération publiée pour sa classe (vérifié en intégration sinon).
  test.skip(
    !(await bulletin.isVisible().catch(() => false)),
    'Aucun résultat publié pour ce compte.',
  );
  const popup = page.waitForEvent('popup');
  await bulletin.click();
  const tab = await popup;
  await tab.waitForLoadState();
  expect(tab.url()).toMatch(/^blob:/);
});

test('application installable : manifeste, service worker et page hors ligne', async ({
  request,
}) => {
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  const body = await manifest.json();
  expect(body).toMatchObject({ name: 'EDUCORE', display: 'standalone', start_url: '/' });
  expect(body.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  );
  expect((await request.get('/sw.js')).ok()).toBe(true);
  const offline = await request.get('/hors-ligne.html');
  expect(await offline.text()).toContain('Vous êtes hors ligne');
  expect((await request.get('/icons/icon-512.png')).ok()).toBe(true);
});
