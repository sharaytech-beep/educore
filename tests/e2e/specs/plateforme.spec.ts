import { expect, test } from '@playwright/test';

test.describe('Module 00 : la plateforme répond', () => {
  test("l'API répond sur /api/v1/health avec la base et Redis opérationnels", async ({
    request,
  }) => {
    const res = await request.get('/api/v1/health');
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', checks: { database: 'ok', redis: 'ok' } });
  });

  test("la page d'accueil affiche l'état réel des services", async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('EDUCORE', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'État de la plateforme' })).toBeVisible();
    await expect(page.getByText('Opérationnel')).toHaveCount(3);
  });
});
