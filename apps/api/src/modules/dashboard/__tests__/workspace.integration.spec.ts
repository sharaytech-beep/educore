/**
 * Tests d'intégration du module 05 (prompt 05, « Tests ») : registre des modules (module désactivé → 403
 * MODULE_DISABLED, données conservées, dépendances), recherche globale, tableau de bord, notifications,
 * isolation entre établissements et permissions.
 */
import { Controller, Get, Module, type INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RequirePermission } from '../../../core/auth/decorators';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';

/** Routes témoins de modules métier pas encore construits : seul le guard central est testé ici. */
@Controller('test-modules')
class ProbeController {
  @RequirePermission('library.resource.read')
  @Get('library')
  library() {
    return { ok: true };
  }

  @RequirePermission('facilities.equipment.manage')
  @Get('facilities')
  facilities() {
    return { ok: true };
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
let A: Inst;
let B: Inst;
let dgA: Agent;
let dgB: Agent;
let teacherA: Agent;
let teacherAId: string;
let teacherBId: string;

beforeAll(async () => {
  app = await createTestApp(env, mail, [ProbeModule]);
  A = await fx.institution('A');
  B = await fx.institution('B');
  const role = (inst: Inst, code: string) => ({
    memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
  });
  const users = {
    dgA: await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }),
    dgB: await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true }),
    teacherA: await fx.user('teachera', role(A, 'teacher')),
    teacherB: await fx.user('teacherb', role(B, 'teacher')),
  };
  teacherAId = users.teacherA.id;
  teacherBId = users.teacherB.id;
  dgA = await signIn(app, fx, users.dgA);
  dgB = await signIn(app, fx, users.dgB);
  teacherA = await signIn(app, fx, users.teacherA);
  await fx.owner.campus.create({
    data: { institutionId: A.id, code: 'PLT', name: `Plateau ${fx.run}`, isMain: true },
  });
});

afterAll(async () => {
  await fx.owner.module.update({ where: { code: 'facilities' }, data: { status: 'available' } });
  await app?.close();
  await fx.close();
});

describe('registre des modules', () => {
  it('liste les 22 modules, activés par défaut', async () => {
    const res = await dgA.get('/api/v1/institution/modules');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(22);
    expect(res.body.every((m: { enabled: boolean }) => m.enabled)).toBe(true);
  });

  it('désactive un module : 403 MODULE_DISABLED, permissions retirées, autre établissement intact', async () => {
    expect((await dgA.get('/api/v1/test-modules/library')).status).toBe(200);

    const off = await dgA.patch('/api/v1/institution/modules/library').send({ enabled: false });
    expect(off.status).toBe(200);
    expect(off.body.enabled).toBe(false);

    const blocked = await dgA.get('/api/v1/test-modules/library');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('MODULE_DISABLED');
    const me = await dgA.get('/api/v1/auth/me');
    expect(me.body.permissions).not.toContain('library.resource.read');
    expect(me.body.permissions).toContain('institution.settings.read');

    expect((await dgB.get('/api/v1/test-modules/library')).status).toBe(200);

    const audit = await dgA.get('/api/v1/audit-logs?q=institution.module.disabled');
    expect(audit.body.data[0]).toMatchObject({ after: { module: 'library', enabled: false } });

    expect(
      (await dgA.patch('/api/v1/institution/modules/library').send({ enabled: true })).status,
    ).toBe(200);
    expect((await dgA.get('/api/v1/test-modules/library')).status).toBe(200);
  });

  it('respecte les dépendances entre modules', async () => {
    const res = await dgA.patch('/api/v1/institution/modules/academics').send({ enabled: false });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MODULE_REQUIRED_BY_OTHERS');
    expect(res.body.error.details.modules).toContain('students');
  });

  it('un module en maintenance est fermé pour tous les établissements', async () => {
    await fx.owner.module.update({
      where: { code: 'facilities' },
      data: { status: 'maintenance' },
    });
    const res = await dgB.get('/api/v1/test-modules/facilities');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MODULE_DISABLED');
    await fx.owner.module.update({ where: { code: 'facilities' }, data: { status: 'available' } });
    expect((await dgB.get('/api/v1/test-modules/facilities')).status).toBe(200);
  });

  it('refuse l’activation sans la permission, et un module inconnu', async () => {
    expect(
      (await teacherA.patch('/api/v1/institution/modules/library').send({ enabled: false })).status,
    ).toBe(403);
    expect(
      (await dgA.patch('/api/v1/institution/modules/inconnu').send({ enabled: false })).status,
    ).toBe(404);
  });
});

describe('recherche globale', () => {
  it('trouve dans son établissement seulement, selon les permissions', async () => {
    const res = await dgA.get(`/api/v1/search?q=${encodeURIComponent(`Plateau ${fx.run}`)}`);
    expect(res.status).toBe(200);
    const campus = res.body.find((g: { label: string }) => g.label === 'Campus');
    expect(campus.hits[0]).toMatchObject({
      title: `Plateau ${fx.run}`,
      href: '/etablissement/campus',
    });

    expect((await dgB.get(`/api/v1/search?q=Plateau%20${fx.run}`)).body).toEqual([]);
    expect((await teacherA.get(`/api/v1/search?q=Plateau%20${fx.run}`)).body).toEqual([]);
    expect((await dgA.get('/api/v1/search?q=a')).status).toBe(400);
  });
});

describe('tableau de bord', () => {
  it('renvoie des indicateurs réels au directeur, aucune carte à l’enseignant', async () => {
    const layout = { widgets: ['institution.campuses', 'activity.audit'] };
    const res = await dgA.put('/api/v1/dashboard/layout').send(layout);
    expect(res.status).toBe(200);
    const card = (
      body: { widgets: Array<{ code: string; result: Record<string, unknown> }> },
      code: string,
    ) => body.widgets.find((w) => w.code === code)!.result;
    expect(card(res.body, 'institution.campuses').value).toBe(1);
    const audit = card(res.body, 'activity.audit').items as Array<{ title: string }>;
    expect(audit.length).toBeGreaterThan(0);
    expect(audit[0]!.title).not.toMatch(/^institution\./);

    const b = await dgB.put('/api/v1/dashboard/layout').send(layout);
    expect(card(b.body, 'institution.campuses').value).toBe(0);

    const teacher = await teacherA.get('/api/v1/dashboard');
    expect(teacher.status).toBe(200);
    expect(teacher.body.widgets).toEqual([]);
  });
});

describe('notifications', () => {
  it('chacun ne voit et ne lit que les siennes', async () => {
    const created = await fx.owner.notification.create({
      data: {
        institutionId: A.id,
        userId: teacherAId,
        category: 'test',
        title: 'Bienvenue',
        link: '/',
      },
    });
    const other = await fx.owner.notification.create({
      data: { institutionId: B.id, userId: teacherBId, category: 'test', title: 'Autre' },
    });

    const summary = await teacherA.get('/api/v1/notifications/summary');
    expect(summary.body.unread).toBe(1);
    expect(summary.body.latest[0].title).toBe('Bienvenue');
    expect((await dgA.get('/api/v1/notifications/summary')).body.unread).toBe(0);

    expect((await teacherA.post(`/api/v1/notifications/${other.id}/read`)).status).toBe(404);
    expect((await teacherA.post(`/api/v1/notifications/${created.id}/read`)).status).toBe(204);
    expect((await teacherA.get('/api/v1/notifications?unread=true')).body.meta.total).toBe(0);
  });
});
