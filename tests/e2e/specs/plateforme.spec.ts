import { expect, test } from '@playwright/test';

test.describe('Module 00 : la plateforme répond', () => {
  test("l'API répond sur /api/v1/health et la base est opérationnelle", async ({ request }) => {
    const res = await request.get('/api/v1/health');
    const body = (await res.json()) as { checks: { database: string } };
    expect(body.checks.database).toBe('ok');
  });

  test('une page protégée renvoie vers la connexion', async ({ page }) => {
    await page.goto('/etudiants');
    await expect(page).toHaveURL(/\/connexion/);
    await expect(page.getByRole('heading', { name: /connexion/i })).toBeVisible();
  });

  test("l'adresse principale présente EDUCORE et mène à la connexion", async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/decouvrir/);
    await expect(page.locator('#bientot').getByText('Bientôt disponible').first()).toBeVisible();
    await page.getByRole('link', { name: 'Se connecter' }).first().click();
    await expect(page).toHaveURL(/\/connexion/);
  });
});
