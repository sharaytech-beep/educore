import { expect, test, type Page } from '@playwright/test';

/**
 * Chaque formulaire de modification du back-office est ouvert sur une donnée du seed puis enregistré sans
 * changement : l'API doit accepter (aucune réponse 4xx/5xx), la fenêtre doit se fermer, aucune erreur JavaScript.
 * Cela vérifie le branchement complet écran → API → base pour tous les formulaires « Modifier ».
 */
const email = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

// Une seule connexion pour tout le fichier (la limitation des tentatives refuserait des connexions répétées).
const state = 'test-results/.directeur-state.json';
test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
  await page.context().storageState({ path: state });
  await context.close();
});
test.use({ storageState: state });
test.describe.configure({ mode: 'serial' });

async function login(_page: Page) {}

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

/** Ouvre chaque bouton « Modifier… » de la page et enregistre le formulaire tel quel. */
async function saveEveryEditForm(page: Page, problems: string[], where: string) {
  const report: string[] = [];
  await page
    .getByRole('button', { name: /^Modifier/ })
    .first()
    .waitFor({ timeout: 15_000 })
    .catch(() => undefined);
  const count = await page.getByRole('button', { name: /^Modifier/ }).count();
  let opened = 0;
  for (let i = 0; i < Math.min(count, 8); i++) {
    const button = page.getByRole('button', { name: /^Modifier/ }).nth(i);
    if (!(await button.isVisible()) || !(await button.isEnabled())) continue;
    const label = (await button.getAttribute('aria-label')) ?? (await button.innerText());
    const before = problems.length;
    await button.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor({ timeout: 2_000 }).catch(() => undefined);
    if (!(await dialog.isVisible())) {
      // Formulaire intégré à la page (ex. identité de l'étudiant).
      const inline = page.getByRole('button', { name: /^Enregistrer/ }).first();
      if (await inline.isVisible().catch(() => false)) {
        opened++;
        await inline.click();
        await expect(inline)
          .toBeHidden({ timeout: 15_000 })
          .catch(() => {
            report.push(`${where} « ${label} » : le formulaire intégré ne s'est pas refermé`);
          });
        await page.waitForLoadState('networkidle');
        if (problems.length > before)
          report.push(`${where} « ${label} » : ${problems.slice(before).join(' | ')}`);
      } else if (!page.url().endsWith(where)) {
        await page.goBack();
        await page.waitForLoadState('networkidle');
      }
      continue;
    }
    opened++;
    const submit = dialog
      .locator('button[type="submit"]')
      .or(dialog.getByRole('button', { name: /^Enregistrer/ }))
      .last();
    await submit.click();
    await expect(dialog)
      .toBeHidden({ timeout: 15_000 })
      .catch(async () => {
        const text = await dialog.innerText();
        report.push(`${where} « ${label} » : la fenêtre reste ouverte → ${text.slice(0, 200)}`);
        await page.keyboard.press('Escape');
      });
    await page.waitForLoadState('networkidle');
    if (problems.length > before)
      report.push(`${where} « ${label} » : ${problems.slice(before).join(' | ')}`);
  }
  return { report, opened };
}

const listPages = [
  '/etablissement/campus',
  '/etablissement/salles',
  '/etablissement/annees',
  '/etablissement/numerotation',
  '/etablissement/signataires',
  '/academique/matieres',
  '/academique/classes',
  '/admissions/pieces',
  '/mon-compte',
];

for (const path of listPages) {
  test(`formulaires de modification : ${path}`, async ({ page }) => {
    test.setTimeout(120_000);
    await login(page);
    const problems = watch(page);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const { report, opened } = await saveEveryEditForm(page, problems, path);
    expect(report, report.join('\n')).toEqual([]);
    expect(opened, 'au moins un formulaire ouvert').toBeGreaterThan(0);
  });
}

const detailPages: { list: string; pattern: RegExp }[] = [
  { list: '/academique/maquettes', pattern: /\/academique\/maquettes\/[^/]+$/ },
  { list: '/admissions/campagnes', pattern: /\/admissions\/campagnes\/[^/]+$/ },
  { list: '/etudiants', pattern: /\/etudiants\/[0-9a-f-]{36}$/ },
  { list: '/utilisateurs', pattern: /\/utilisateurs\/[0-9a-f-]{36}$/ },
];

for (const { list, pattern } of detailPages) {
  test(`formulaires de modification : fiche depuis ${list}`, async ({ page }) => {
    test.setTimeout(120_000);
    await login(page);
    const problems = watch(page);
    await page.goto(list);
    await page.waitForLoadState('networkidle');
    const row = page.locator('tbody tr').first();
    const link = row.getByRole('link').first();
    if (await link.count()) await link.click();
    else await row.locator('td').first().click();
    await expect(page).toHaveURL(pattern, { timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    const { report, opened } = await saveEveryEditForm(page, problems, list);
    expect(report, report.join('\n')).toEqual([]);
    expect(opened, 'au moins un formulaire ouvert').toBeGreaterThan(0);
  });
}
