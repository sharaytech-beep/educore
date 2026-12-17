import { expect, test, type Page } from '@playwright/test';

/**
 * Passage sur tous les écrans du back-office avec le compte directeur du seed : chaque page doit s'afficher sans
 * erreur JavaScript et sans appel API en échec (4xx/5xx). Les fiches détail sont ouvertes depuis la première ligne
 * de leur liste.
 */
const email = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

const pages = [
  '/',
  '/etablissement',
  '/etablissement/parametres',
  '/etablissement/campus',
  '/etablissement/salles',
  '/etablissement/annees',
  '/etablissement/numerotation',
  '/etablissement/signataires',
  '/etablissement/modules',
  '/academique',
  '/academique/diplomes',
  '/academique/matieres',
  '/academique/maquettes',
  '/academique/classes',
  '/academique/regles',
  '/admissions',
  '/admissions/campagnes',
  '/admissions/candidatures',
  '/admissions/pieces',
  '/etudiants',
  '/etudiants/nouveau',
  '/etudiants/import',
  '/etudiants/reinscription',
  '/documents',
  '/documents/demandes',
  '/documents/cartes',
  '/documents/modeles',
  '/documents/modeles/students.school_certificate',
  '/enseignants',
  '/enseignants/affectations',
  '/enseignants/heures',
  '/enseignants/vacations',
  '/emplois-du-temps',
  '/emplois-du-temps/classes',
  '/emplois-du-temps/reservations',
  '/presences',
  '/presences/surveillance',
  '/presences/justificatifs',
  '/presences/statistiques',
  '/presences/regles',
  '/notes',
  '/notes/corrections',
  '/notes/examens',
  '/notes/baremes',
  '/utilisateurs',
  '/utilisateurs/invitations',
  '/utilisateurs/roles',
  '/journal-audit',
  '/mon-compte',
];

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

async function login(page: Page) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
}

test('tous les écrans du directeur s’affichent sans erreur', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page);
  const problems = watch(page);
  const report: string[] = [];
  for (const path of pages) {
    const before = problems.length;
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    const alert = page.getByRole('alert').filter({ hasText: /erreur|impossible|échec/i });
    if (await alert.count()) problems.push(`alerte : ${await alert.first().innerText()}`);
    if (problems.length > before) report.push(`${path} → ${problems.slice(before).join(' | ')}`);
  }
  expect(report, report.join('\n')).toEqual([]);
});

const details: { list: string; pattern: RegExp }[] = [
  { list: '/academique/maquettes', pattern: /\/academique\/maquettes\/[^/]+$/ },
  { list: '/admissions/campagnes', pattern: /\/admissions\/campagnes\/[^/]+$/ },
  { list: '/admissions/candidatures', pattern: /\/admissions\/candidatures\/[^/]+$/ },
  { list: '/etudiants', pattern: /\/etudiants\/[0-9a-f-]{36}$/ },
  { list: '/enseignants', pattern: /\/enseignants\/[0-9a-f-]{36}$/ },
  { list: '/utilisateurs', pattern: /\/utilisateurs\/[0-9a-f-]{36}$/ },
  { list: '/utilisateurs/roles', pattern: /\/utilisateurs\/roles\/[^/]+$/ },
];

for (const { list, pattern } of details) {
  test(`fiche détail depuis ${list}`, async ({ page }) => {
    await login(page);
    const problems = watch(page);
    await page.goto(list);
    await page.waitForLoadState('networkidle');
    const row = page.locator('tbody tr').first();
    await expect(row).toBeVisible();
    const link = row.getByRole('link').first();
    if (await link.count()) await link.click();
    else await row.locator('td').first().click();
    await expect(page).toHaveURL(pattern, { timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    for (const tab of await page.getByRole('tab').all()) {
      await tab.click();
      await page.waitForLoadState('networkidle');
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
}
