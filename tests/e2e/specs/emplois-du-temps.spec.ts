import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Module 10 : calendrier de la classe du seed, glisser-déposer (proposition de déplacement contrôlée par le
 * serveur), séance ponctuelle refusée sur un créneau occupé, puis planifiée ailleurs en forçant l'avertissement
 * de volume, et annulée (le test peut être rejoué : une séance annulée ne bloque plus le créneau).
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

async function choose(dialog: Locator, label: string, text: string) {
  const option = dialog.getByLabel(label).locator('option', { hasText: text }).first();
  await expect(option).toBeAttached({ timeout: 15_000 });
  await dialog.getByLabel(label).selectOption((await option.getAttribute('value'))!);
}

/** Prochain lundi à au moins `weeks` semaines (AAAA-MM-JJ). */
function mondayIn(weeks: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + weeks * 7 + ((8 - (d.getUTCDay() || 7)) % 7));
  return d.toISOString().slice(0, 10);
}

test('calendrier, conflit bloquant, séance ponctuelle et annulation', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, director);
  await page.goto('/emplois-du-temps');

  // Vue semaine : les séances de la série du seed (Algorithmique le lundi, 8 h–10 h).
  const block = page.getByRole('button', { name: /Algorithmique/ }).first();
  await expect(block).toBeVisible({ timeout: 15_000 });

  // Glisser-déposer : propose un déplacement (contrôlé par le serveur), rien n'est enregistré sans confirmation.
  const box = (await block.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, box.y + 90, { steps: 8 });
  await page.mouse.up();
  const moved = page.getByRole('dialog').filter({ hasText: 'Modifier la séance' });
  await expect(moved).toBeVisible({ timeout: 15_000 });
  await moved.getByRole('button', { name: 'Annuler' }).click();
  await expect(moved).toHaveCount(0);

  // Séance ponctuelle sur le créneau de la série : refus bloquant (classe et salle déjà occupées).
  const monday = mondayIn(2);
  await page.getByRole('button', { name: 'Séance ponctuelle' }).click();
  const dialog = page.getByRole('dialog');
  await choose(dialog, 'Emploi du temps (classe) *', 'GL');
  await choose(dialog, 'Cours (affectation) *', 'Analyse 1');
  await dialog.getByLabel('Date *').fill(monday);
  await dialog.getByLabel('Début *').fill('08:00');
  await dialog.getByLabel('Fin *').fill('10:00');
  await choose(dialog, 'Salle', 'Salle 101');
  await dialog.getByRole('button', { name: 'Vérifier et planifier' }).click();
  await expect(
    dialog.getByText('Enregistrement impossible : corrigez les conflits bloquants.'),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(dialog.getByText('Bloquant').first()).toBeVisible();

  // Même jour, en fin d'après-midi : aucun conflit, la séance est planifiée.
  await dialog.getByLabel('Début *').fill('17:00');
  await dialog.getByLabel('Fin *').fill('18:30');
  await dialog.getByLabel('Objet').fill('Rattrapage e2e');
  await dialog.getByRole('button', { name: 'Vérifier et planifier' }).click();

  // Le volume prévu d'Analyse 1 (40 h) est déjà programmé : avertissement, forcé avec un motif.
  await expect(dialog.getByText('Des avertissements demandent confirmation.')).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    dialog.getByText(/Volume prévu dépassé : 41,5 h programmées pour 40 h/),
  ).toBeVisible();
  await dialog.getByLabel(/Motif pour forcer/).fill('Rattrapage demandé par la direction');
  await dialog.getByRole('button', { name: 'Forcer et enregistrer' }).click();
  await expect(page.getByText('Séance planifiée.')).toBeVisible({ timeout: 15_000 });

  // Vue liste de la période : la séance apparaît ; on l'annule avec un motif.
  await page.getByRole('button', { name: 'Liste' }).click();
  const row = page.getByRole('button', { name: /17:00–18:30.*Analyse 1/ }).first();
  await expect(row).toBeVisible({ timeout: 15_000 });
  await row.click();
  await page.getByRole('button', { name: 'Annuler la séance' }).click();
  const cancel = page.getByRole('dialog').filter({ hasText: 'Motif de l’annulation' });
  await cancel.getByLabel('Motif de l’annulation *').fill('Test e2e');
  await cancel.getByRole('button', { name: 'Annuler la séance' }).click();
  await expect(page.getByText('Séance annulée.')).toBeVisible({ timeout: 15_000 });
});
