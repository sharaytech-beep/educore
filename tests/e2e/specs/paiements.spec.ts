import { expect, test, type Page } from '@playwright/test';

/**
 * Module 15 — scénario 3 du PRD : facture de 500 000 FCFA, paiement de 200 000 FCFA → payé 200 000, reste dû
 * 300 000, reçu généré. La facture est émise par l'API ; le paiement est saisi à l'écran par le directeur du seed
 * (virement : la caisse en espèces est réservée au caissier).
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

test('scénario 3 : facture 500 000, paiement 200 000, reste 300 000, reçu', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, director);
  const students = await page.request.get('/api/v1/students?pageSize=1&sort=lastName');
  const student = ((await students.json()) as { data: { id: string }[] }).data[0]!;
  const label = `Scénario 3 e2e ${Date.now()}`;
  const created = await page.request.post('/api/v1/invoices', {
    data: {
      studentId: student.id,
      issue: true,
      label,
      lines: [{ label: 'Frais de scolarité', quantity: 1, unitAmount: 500_000 }],
    },
  });
  expect(created.status()).toBe(201);
  const invoice = (await created.json()) as { id: string; number: string };

  await page.goto(`/finances/factures/${invoice.id}`);
  await page.getByRole('button', { name: 'Enregistrer un paiement' }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Enregistrer un paiement' });
  await dialog.getByLabel('Mode de paiement *').selectOption({ label: 'Virement bancaire' });
  await expect(dialog.getByLabel('Montant reçu (FCFA) *')).toHaveValue('500000', {
    timeout: 15_000,
  });
  await dialog.getByLabel('Montant reçu (FCFA) *').fill('200000');
  await dialog.getByLabel('Référence *').fill(`VIR-${Date.now()}`);
  await expect(dialog.getByLabel(`Montant affecté à ${invoice.number}`)).toHaveValue('200000');
  await dialog.getByRole('button', { name: 'Enregistrer et établir le reçu' }).click();

  // La fiche facture se recharge : payé 200 000, reste dû 300 000, paiement listé.
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: /Partiellement payée/ })).toBeVisible({
    timeout: 15_000,
  });
  const amounts = page.locator('dl').first();
  await expect(amounts.getByText('Payé').locator('..')).toContainText('200 000');
  await expect(amounts.getByText('Reste dû').locator('..')).toContainText('300 000');

  const paymentRow = page.getByRole('row').filter({ hasText: /REC-/ });
  await expect(paymentRow).toContainText('200 000');
  await paymentRow.click();
  await expect(page).toHaveURL(/\/finances\/paiements\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  const paymentId = page.url().split('/').pop()!;
  await expect(page.getByRole('heading', { name: /Paiement REC-/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reçu' })).toBeVisible();

  const receipt = await page.request.get(`/api/v1/payments/${paymentId}/receipt`);
  expect(receipt.status()).toBe(200);
  expect(receipt.headers()['content-type']).toContain('application/pdf');

  const detail = (await (await page.request.get(`/api/v1/invoices/${invoice.id}`)).json()) as {
    paidAmount: number;
    balance: number;
  };
  expect(detail.paidAmount).toBe(200_000);
  expect(detail.balance).toBe(300_000);
});

test('paiements, impayés, remboursements, caisse et tableaux s’ouvrent', async ({ page }) => {
  await login(page, director);
  await page.goto('/finances/paiements');
  await expect(page.getByRole('button', { name: 'Enregistrer un paiement' })).toBeVisible({
    timeout: 15_000,
  });
  await page.goto('/finances/impayes');
  await expect(page.getByRole('heading', { name: 'Relances envoyées' })).toBeVisible({
    timeout: 15_000,
  });
  await page.goto('/finances/remboursements');
  await expect(page.getByLabel('Statut')).toHaveValue('pending', { timeout: 15_000 });
  await page.goto('/finances/caisse');
  await expect(page.getByRole('heading', { name: 'Caisses' })).toBeVisible({ timeout: 15_000 });
  await page.goto('/finances/tableaux');
  await expect(page.getByText('Taux de recouvrement')).toBeVisible({ timeout: 15_000 });
  await page.goto('/finances/reglages');
  await expect(page.getByRole('heading', { name: 'Modes de paiement' })).toBeVisible({
    timeout: 15_000,
  });
});
