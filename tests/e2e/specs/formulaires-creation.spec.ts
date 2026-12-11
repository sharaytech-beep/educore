import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Formulaires de création du back-office : chaque formulaire est rempli avec des valeurs uniques, enregistré, puis
 * la nouvelle donnée doit apparaître dans la liste. Aucun appel API ne doit échouer. Rejouable (suffixe unique).
 */
const email = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';
const state = 'test-results/.directeur-state-creation.json';
const tag = Date.now().toString().slice(-5);

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
  await context.storageState({ path: state });
  await context.close();
});
test.use({ storageState: state });

/**
 * Nettoyage : supprime (ou archive, si des données y sont rattachées) tout ce que ce fichier a créé, y compris lors
 * de passages précédents interrompus, pour ne pas polluer les données de démonstration.
 */
const created = /^(Campus|Département|Salle|Signataire|Matière|Classe|Pièce|Rôle) test \d{5}$/i;
test.afterAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: state });
  const api = context.request;
  const resources = [
    'campuses',
    'departments',
    'rooms',
    'institution/signatories',
    'subjects',
    'classes',
    'required-documents',
    'roles',
  ];
  // Ordre inverse des dépendances : salles et départements avant les campus.
  for (const resource of [...resources].reverse()) {
    const res = await api.get(`/api/v1/${resource}?pageSize=100&q=test`);
    if (!res.ok()) continue;
    const body = await res.json();
    const items: Record<string, unknown>[] = Array.isArray(body) ? body : (body.items ?? []);
    for (const item of items) {
      const name = String(item.name ?? item.label ?? item.fullName ?? '');
      if (!created.test(name)) continue;
      const del = await api.delete(`/api/v1/${resource}/${item.id}`);
      if (!del.ok()) await api.post(`/api/v1/${resource}/${item.id}/archive`);
    }
  }
  await context.close();
});
test.describe.configure({ mode: 'serial' });

function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`JS : ${e.message}`));
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 400) {
      problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
    }
  });
  return problems;
}

async function open(page: Page, path: string, button: string | RegExp) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: button }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function submit(dialog: Locator) {
  await dialog
    .locator('button[type="submit"]')
    .or(dialog.getByRole('button', { name: /^(Enregistrer|Créer|Envoyer)/ }))
    .last()
    .click();
  await expect(dialog).toBeHidden({ timeout: 15_000 });
}

/** Choisit la première vraie valeur d'une liste (en sautant l'option vide « Choisir… » s'il y en a une). */
async function pick(field: Locator) {
  await expect(field.locator('option:not([value=""])').first()).toBeAttached({ timeout: 10_000 });
  const value = await field.locator('option:not([value=""])').first().getAttribute('value');
  await field.selectOption(value!);
}

test('créer un campus', async ({ page }) => {
  const problems = watch(page);
  const d = await open(page, '/etablissement/campus', 'Nouveau campus');
  await d.getByLabel(/^Code/).fill(`T${tag}`);
  await d.getByLabel(/^Nom/).fill(`Campus test ${tag}`);
  await d.getByLabel('Ville').fill('Thiès');
  await submit(d);
  await expect(page.getByText(`Campus test ${tag}`).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('créer un département', async ({ page }) => {
  const problems = watch(page);
  const d = await open(page, '/etablissement/campus', 'Nouveau département');
  await pick(d.getByLabel(/^Campus/));
  await d.getByLabel(/^Code/).fill(`D${tag}`);
  await d.getByLabel(/^Nom/).fill(`Département test ${tag}`);
  await submit(d);
  await expect(page.getByText(`Département test ${tag}`).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('créer une salle', async ({ page }) => {
  const problems = watch(page);
  const d = await open(page, '/etablissement/salles', 'Nouvelle salle');
  await pick(d.getByLabel(/^Campus/));
  await d.getByLabel(/^Nom de la salle/).fill(`Salle test ${tag}`);
  await pick(d.getByLabel(/^Type/));
  await d.getByLabel(/^Capacité/).fill('40');
  await submit(d);
  await expect(page.getByText(`Salle test ${tag}`).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('créer un signataire', async ({ page }) => {
  const problems = watch(page);
  const d = await open(page, '/etablissement/signataires', 'Nouveau signataire');
  await d.getByLabel(/^Nom complet/).fill(`Signataire Test ${tag}`);
  await d.getByLabel(/^Fonction/).fill('Directeur des études');
  await submit(d);
  await expect(page.getByText(`Signataire Test ${tag}`).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('créer une matière', async ({ page }) => {
  const problems = watch(page);
  const d = await open(page, '/academique/matieres', 'Nouvelle matière');
  await d.getByLabel(/^Code/).fill(`MT${tag}`);
  await d.getByLabel(/^Intitulé/).fill(`Matière test ${tag}`);
  await submit(d);
  await page
    .getByPlaceholder(/Rechercher|Code|Nom|Intitulé/)
    .first()
    .fill(`MT${tag}`);
  await expect(page.getByText(`Matière test ${tag}`).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('créer une classe', async ({ page }) => {
  const problems = watch(page);
  const d = await open(page, '/academique/classes', 'Nouvelle classe');
  await pick(d.getByLabel(/^Formation/));
  await pick(d.getByLabel(/^Niveau/));
  await d.getByLabel(/^Code/).fill(`CL${tag}`);
  await d.getByLabel(/^Nom/).fill(`Classe test ${tag}`);
  await d.getByLabel(/^Capacité/).fill('30');
  await submit(d);
  await expect(page.getByText(`Classe test ${tag}`).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('créer une pièce exigée', async ({ page }) => {
  const problems = watch(page);
  const d = await open(page, '/admissions/pieces', 'Nouvelle pièce');
  await d.getByLabel(/^Code/).fill(`P${tag}`);
  await d.getByLabel(/^Libellé/).fill(`Pièce test ${tag}`);
  // Facultative : une pièce obligatoire bloquerait le dépôt des dossiers du parcours candidat.
  await d.getByLabel('Pièce obligatoire pour déposer le dossier').uncheck();
  await submit(d);
  await expect(page.getByText(`Pièce test ${tag}`).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('créer un rôle', async ({ page }) => {
  const problems = watch(page);
  const d = await open(page, '/utilisateurs/roles', 'Nouveau rôle');
  await d.getByLabel(/^Nom/).fill(`Rôle test ${tag}`);
  await d.getByLabel('Description').fill('Créé par le test de bout en bout');
  await submit(d);
  // La création ouvre la fiche du rôle.
  await expect(page.getByText(`Rôle test ${tag}`).first()).toBeVisible({ timeout: 15_000 });
  expect(problems).toEqual([]);
});

test('inviter un utilisateur', async ({ page }) => {
  test.setTimeout(90_000);
  const d = await open(page, '/utilisateurs', 'Inviter');
  await d.getByLabel(/^Adresse e-mail/).fill(`invite${tag}@institut-a.test`);
  await pick(d.getByLabel(/^Rôle/));
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/invitations') && r.request().method() === 'POST',
  );
  await d.getByRole('button', { name: 'Envoyer l’invitation' }).click();
  const r = await response;
  if (r.status() === 503) {
    // Sans serveur d'e-mails (Mailpit), l'invitation est refusée avec un message clair : rien n'est créé.
    await expect(
      d
        .getByText('n’a pas pu être envoyée', { exact: false })
        .or(d.getByText("n'a pas pu être envoyée", { exact: false })),
    ).toBeVisible();
    test.skip(true, 'Serveur d’e-mails absent (lancer Mailpit) : refus propre vérifié.');
  }
  expect(r.status()).toBe(201);
  await expect(d).toBeHidden({ timeout: 15_000 });
  await page.goto('/utilisateurs/invitations');
  await expect(page.getByText(`invite${tag}@institut-a.test`).first()).toBeVisible();
});
