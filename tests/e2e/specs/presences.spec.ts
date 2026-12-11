import { expect, test, type Page } from '@playwright/test';

/**
 * Module 11 : le directeur planifie une séance d'Algorithmique 1 commencée il y a peu (aujourd'hui), l'enseignant
 * du seed (prof@…) la retrouve dans « Mes cours du jour », fait l'appel (un absent) et l'enregistre ; la fiche de
 * présence de l'étudiant compte l'absence. La séance est annulée à la fin pour que le test puisse être rejoué.
 */
const director = process.env.E2E_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const teacher = director.replace('directeur@', 'prof@');
const password = process.env.E2E_DIRECTOR_PASSWORD ?? 'Demo-Dev-2026!';

async function login(page: Page, email: string) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
}

async function logout(page: Page) {
  await page.request.post('/api/v1/auth/logout');
  await page.context().clearCookies();
}

const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

test('appel par l’enseignant et absence comptée sur la fiche', async ({ page }) => {
  test.setTimeout(120_000);
  // Fuseau Africa/Dakar = UTC : l'heure murale est l'heure UTC.
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  test.skip(nowMin > 22 * 60 + 30, 'Séance impossible à placer si tard dans la journée.');
  const start = Math.max(0, Math.floor((nowMin - 20) / 5) * 5);
  const end = start + 60;

  await login(page, director);
  const assignments = await (
    await page.request.get('/api/v1/teaching-assignments?pageSize=100')
  ).json();
  const alg = assignments.data.find(
    (a: { subjectName: string; className: string }) =>
      a.subjectName === 'Algorithmique 1' && a.className.includes('GL'),
  );
  expect(alg).toBeTruthy();
  const schedules = await (
    await page.request.get(`/api/v1/schedules?classId=${alg.classId}&pageSize=10`)
  ).json();
  // Séances de test laissées par un essai interrompu : annulées pour libérer le créneau.
  const leftovers = await (
    await page.request.get(
      `/api/v1/schedule-sessions?from=${today}&to=${today}&classId=${alg.classId}`,
    )
  ).json();
  for (const s of leftovers as { id: string; topic: string | null }[]) {
    if (s.topic === 'Test e2e présences') {
      await page.request.post(`/api/v1/schedule-sessions/${s.id}/cancel`, {
        data: { reason: 'Nettoyage du test e2e' },
      });
    }
  }
  const created = await page.request.post(`/api/v1/schedules/${schedules.data[0].id}/sessions`, {
    data: {
      assignmentId: alg.id,
      date: today,
      startTime: hhmm(start),
      endTime: hhmm(end),
      topic: 'Test e2e présences',
      overrideReason: 'Séance de test e2e (présences)',
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const session = ((await created.json()) as { sessions: { id: string }[] }).sessions[0]!;

  try {
    await logout(page);
    await login(page, teacher);

    // « Mes cours du jour » : la séance apparaît, appel à faire.
    await page.goto('/presences');
    const link = page.locator(`a[href="/presences/seance/${session.id}"]`);
    await expect(link).toBeVisible({ timeout: 15_000 });
    await expect(link).toContainText('Appel à faire');
    await link.click();

    // Liste d'appel : tout le monde présent par défaut, un absent.
    const groups = page.getByRole('group', { name: /^Statut de / });
    await expect(groups.first()).toBeVisible({ timeout: 15_000 });
    const label = (await groups.first().getAttribute('aria-label'))!;
    const studentName = label.replace('Statut de ', '');
    await groups.first().getByRole('button', { name: 'Absent' }).click();
    await page.getByRole('button', { name: 'Enregistrer l’appel' }).click();
    await expect(page.getByText('Appel enregistré.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Appel enregistré par/)).toBeVisible();

    // Retour à la liste : l'appel est fait.
    await page.goto('/presences');
    await expect(link).toContainText('Appel fait', { timeout: 15_000 });

    // Le directeur voit l'absence sur la feuille (lecture) avec le nom de l'étudiant.
    await logout(page);
    await login(page, director);
    const sheet = await (
      await page.request.get(`/api/v1/attendance/sessions/${session.id}`)
    ).json();
    const absent = sheet.students.find(
      (s: { firstName: string; lastName: string }) =>
        `${s.firstName} ${s.lastName}` === studentName,
    );
    expect(absent.status).toBe('absent');
  } finally {
    await page.request.post(`/api/v1/schedule-sessions/${session.id}/cancel`, {
      data: { reason: 'Fin du test e2e' },
    });
  }
});
