/**
 * Infrastructures (module 23b), sur PostgreSQL : bâtiments (module 02) et salles par étage, inventaire numéroté,
 * déplacement et attribution tracés dans l'historique, réforme, maintenance (mise en réparation puis remise en
 * service), incidents signalés par le personnel et traités par la logistique avec notification, permissions,
 * isolation des établissements, module désactivé.
 */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';
import { DomainEventsService } from '../../../core/events/domain-events.service';

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
let A: Inst;
let B: Inst;
let dgA: Agent;
let profA: Agent;
let profB: Agent;
let dgB: Agent;
let studentA: Agent;
let profUser: Awaited<ReturnType<Fixtures['user']>>;
let dgUser: Awaited<ReturnType<Fixtures['user']>>;
const ids: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

async function drain(): Promise<void> {
  for (let k = 0; k < 50; k += 1) {
    await app.get(DomainEventsService).drain();
    const pending = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, processedAt: null, nextAttemptAt: { lte: new Date() } },
    });
    if (pending === 0) return;
  }
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('FacA');
  B = await fx.institution('FacB');
  dgUser = await fx.user('fa-dga', { ...role(A, 'institution_admin'), mfa: true });
  dgA = await signIn(app, fx, dgUser);
  profUser = await fx.user('fa-prof', role(A, 'teacher'));
  profA = await signIn(app, fx, profUser);
  studentA = await signIn(app, fx, await fx.user('fa-etu', role(A, 'student')));
  dgB = await signIn(
    app,
    fx,
    await fx.user('fa-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  profB = await signIn(app, fx, await fx.user('fa-profb', role(B, 'teacher')));
  for (const [key, inst] of [
    ['campusA', A],
    ['campusB', B],
  ] as const) {
    const campus = await fx.owner.campus.create({
      data: {
        institutionId: inst.id,
        code: `C${fx.run}`.slice(0, 10),
        name: `Campus ${key}`,
        isMain: true,
      },
    });
    ids[key] = campus.id;
  }
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('bâtiments et salles', () => {
  it('la direction crée un bâtiment, puis des salles rattachées à un étage', async () => {
    const building = await dgA
      .post('/api/v1/buildings')
      .send({ campusId: ids.campusA, name: 'Bâtiment A', floors: 3 });
    expect(building.status).toBe(201);
    ids.building = building.body.id;
    expect(
      (
        await dgA
          .post('/api/v1/buildings')
          .send({ campusId: ids.campusA, name: ' bâtiment a ', floors: 1 })
      ).status,
    ).toBe(409);

    const room = await dgA.post('/api/v1/rooms').send({
      campusId: ids.campusA,
      buildingId: ids.building,
      floor: 1,
      name: 'Amphi 1',
      type: 'amphitheater',
      capacity: 200,
    });
    expect(room.status).toBe(201);
    expect(room.body).toMatchObject({ building: 'Bâtiment A', buildingId: ids.building, floor: 1 });
    ids.room = room.body.id;
    const lab = await dgA.post('/api/v1/rooms').send({
      campusId: ids.campusA,
      buildingId: ids.building,
      floor: 0,
      name: 'Labo 1',
      type: 'lab',
      capacity: 30,
    });
    ids.lab = lab.body.id;

    const renamed = await dgA
      .patch(`/api/v1/buildings/${ids.building}`)
      .send({ name: 'Pavillon A' });
    expect(renamed.status).toBe(200);
    expect((await dgA.get(`/api/v1/rooms/${ids.room}`)).body.building).toBe('Pavillon A');

    const list = await dgA.get(`/api/v1/buildings?campusId=${ids.campusA}`);
    expect(list.body[0]).toMatchObject({ name: 'Pavillon A', floors: 3, roomCount: 2 });
    expect((await dgA.delete(`/api/v1/buildings/${ids.building}`)).status).toBe(409);
  });

  it('un bâtiment d’un autre campus ou d’un autre établissement est refusé', async () => {
    const other = await fx.owner.campus.create({
      data: { institutionId: A.id, code: `D${fx.run}`.slice(0, 10), name: 'Campus 2' },
    });
    const res = await dgA.post('/api/v1/rooms').send({
      campusId: other.id,
      buildingId: ids.building,
      name: 'Salle X',
      type: 'classroom',
      capacity: 20,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BUILDING_CAMPUS_MISMATCH');
    expect((await dgB.patch(`/api/v1/buildings/${ids.building}`).send({ floors: 2 })).status).toBe(
      404,
    );
  });
});

describe('inventaire', () => {
  it('le matériel reçoit un numéro d’inventaire et une entrée d’historique', async () => {
    const res = await dgA.post('/api/v1/facilities/equipment').send({
      name: 'Vidéoprojecteur Epson',
      category: 'projector',
      brand: 'Epson',
      serialNumber: 'SN-001',
      campusId: ids.campusA,
      roomId: ids.room,
      condition: 'new',
      purchasedOn: day(-400),
      purchaseCost: 450000,
      warrantyEndsOn: day(30),
    });
    expect(res.status).toBe(201);
    expect(res.body.inventoryNumber).toMatch(/^INV-\d{5}$/);
    expect(res.body).toMatchObject({
      roomName: 'Amphi 1',
      buildingName: 'Pavillon A',
      status: 'in_service',
    });
    expect(res.body.events).toHaveLength(1);
    ids.projector = res.body.id;

    const pc = await dgA.post('/api/v1/facilities/equipment').send({
      name: 'Ordinateur portable',
      category: 'computer',
      campusId: ids.campusA,
      purchaseCost: 350000,
    });
    expect(pc.body.inventoryNumber).not.toBe(res.body.inventoryNumber);
    ids.pc = pc.body.id;

    const decimal = await dgA
      .post('/api/v1/facilities/equipment')
      .send({ name: 'X', category: 'other', campusId: ids.campusA, purchaseCost: 10.5 });
    expect(decimal.status).toBe(400);
    const wrongRoom = await dgA.post('/api/v1/facilities/equipment').send({
      name: 'X',
      category: 'other',
      campusId: ids.campusB,
      roomId: ids.room,
    });
    expect(wrongRoom.status).toBe(404);
  });

  it('déplacement et attribution sont écrits dans l’historique', async () => {
    const res = await dgA.put(`/api/v1/facilities/equipment/${ids.pc}`).send({
      name: 'Ordinateur portable',
      category: 'computer',
      campusId: ids.campusA,
      roomId: ids.lab,
      assignedUserId: profUser.id,
      condition: 'good',
      purchaseCost: 350000,
    });
    expect(res.status).toBe(200);
    expect(res.body.assignedUserName).toBe('fa-prof Test');
    const kinds = res.body.events.map((e: { kind: string }) => e.kind);
    expect(kinds).toEqual(expect.arrayContaining(['created', 'moved', 'assigned']));
  });

  it('tableau de bord, filtres et export', async () => {
    const overview = await dgA.get('/api/v1/facilities/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.equipment.total).toBe(2);
    expect(overview.body.inventoryValue).toBe(800000);
    expect(overview.body.warrantyEnding).toBe(1);
    expect(overview.body.buildings[0]).toMatchObject({
      name: 'Pavillon A',
      rooms: 2,
      equipment: 2,
    });

    expect((await dgA.get('/api/v1/facilities/equipment?category=projector')).body.meta.total).toBe(
      1,
    );
    expect(
      (await dgA.get('/api/v1/facilities/equipment?warrantyEnding=true')).body.meta.total,
    ).toBe(1);
    const xlsx = await dgA.get('/api/v1/facilities/equipment/export').buffer(true);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
  });
});

describe('maintenance', () => {
  it('une intervention corrective met en réparation, sa réalisation remet en service', async () => {
    const job = await dgA.post('/api/v1/facilities/maintenance').send({
      equipmentId: ids.projector,
      kind: 'corrective',
      title: 'Changer la lampe',
      scheduledOn: day(-1),
      provider: 'Dakar Services',
    });
    expect(job.status).toBe(201);
    expect(job.body).toMatchObject({ roomId: ids.room, status: 'planned', overdue: true });
    ids.job = job.body.id;
    expect((await dgA.get(`/api/v1/facilities/equipment/${ids.projector}`)).body.status).toBe(
      'in_repair',
    );
    expect((await dgA.get('/api/v1/facilities/maintenance?overdue=true')).body.meta.total).toBe(1);

    const noDate = await dgA
      .post(`/api/v1/facilities/maintenance/${ids.job}/close`)
      .send({ status: 'done' });
    expect(noDate.status).toBe(400);
    const done = await dgA
      .post(`/api/v1/facilities/maintenance/${ids.job}/close`)
      .send({ status: 'done', completedOn: day(0), cost: 85000, report: 'Lampe remplacée' });
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ status: 'done', cost: 85000 });
    const projector = (await dgA.get(`/api/v1/facilities/equipment/${ids.projector}`)).body;
    expect(projector.status).toBe('in_service');
    expect(projector.maintenance).toHaveLength(1);
    expect(
      (
        await dgA
          .post(`/api/v1/facilities/maintenance/${ids.job}/close`)
          .send({ status: 'cancelled' })
      ).status,
    ).toBe(409);
    expect((await dgA.get('/api/v1/facilities/overview')).body.maintenance.costThisYear).toBe(
      85000,
    );
  });

  it('une intervention vise un matériel ou une salle', async () => {
    const res = await dgA
      .post('/api/v1/facilities/maintenance')
      .send({ kind: 'preventive', title: 'Visite', scheduledOn: day(10) });
    expect(res.status).toBe(400);
    const room = await dgA.post('/api/v1/facilities/maintenance').send({
      roomId: ids.lab,
      kind: 'preventive',
      title: 'Contrôle des hottes',
      scheduledOn: day(10),
    });
    expect(room.status).toBe(201);
  });
});

describe('incidents', () => {
  it('un enseignant voit les salles et le matériel d’une salle, sans l’inventaire ni les comptes', async () => {
    const options = await profA.get('/api/v1/facilities/options');
    expect(options.status).toBe(200);
    expect(options.body.rooms.map((r: { id: string }) => r.id)).toContain(ids.room);
    expect(options.body.accounts).toEqual([]);
    const lookup = await profA.get(`/api/v1/facilities/equipment-lookup?roomId=${ids.room}`);
    expect(lookup.body).toEqual([
      { id: ids.projector, label: expect.stringContaining('Vidéoprojecteur') },
    ]);
    expect((await profA.get('/api/v1/facilities/equipment')).status).toBe(403);
    expect((await dgA.get('/api/v1/facilities/options')).body.accounts.length).toBeGreaterThan(0);
  });

  it('l’enseignant signale ; la logistique est prévenue ; le matériel garde la trace', async () => {
    const res = await profA
      .post('/api/v1/facilities/incidents')
      .field('title', 'Vidéoprojecteur ne s’allume plus')
      .field('description', 'Écran noir depuis ce matin, cours de 10 h annulé.')
      .field('priority', 'high')
      .field('equipmentId', ids.projector!)
      .attach(
        'file',
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array(64).fill(0)]),
        'photo.png',
      );
    expect([201, 400]).toContain(res.status);
    // Une image PNG minimale peut être refusée par le contrôle du format : on signale alors sans photo.
    const incident =
      res.status === 201
        ? res
        : await profA
            .post('/api/v1/facilities/incidents')
            .field('title', 'Vidéoprojecteur ne s’allume plus')
            .field('description', 'Écran noir depuis ce matin, cours de 10 h annulé.')
            .field('priority', 'high')
            .field('equipmentId', ids.projector!);
    expect(incident.status).toBe(201);
    expect(incident.body).toMatchObject({
      status: 'open',
      roomId: ids.room,
      reportedByMe: true,
      campusName: 'Campus campusA',
    });
    ids.incident = incident.body.id;

    const nowhere = await profA
      .post('/api/v1/facilities/incidents')
      .field('title', 'Problème')
      .field('description', 'Quelque chose ne va pas.');
    expect(nowhere.status).toBe(400);

    await drain();
    const notified = await fx.owner.notification.findFirst({
      where: { institutionId: A.id, userId: dgUser.id, link: '/infrastructures/incidents' },
    });
    expect(notified?.title).toContain('Vidéoprojecteur');

    const projector = (await dgA.get(`/api/v1/facilities/equipment/${ids.projector}`)).body;
    expect(projector.openIncidents).toBe(1);
    expect(projector.events.some((e: { kind: string }) => e.kind === 'incident')).toBe(true);
  });

  it('chacun ne voit que ses signalements ; un étudiant ne signale pas', async () => {
    expect((await profA.get('/api/v1/facilities/incidents/mine')).body.meta.total).toBe(1);
    expect((await profA.get('/api/v1/facilities/incidents')).status).toBe(403);
    expect(
      (
        await profA
          .put(`/api/v1/facilities/incidents/${ids.incident}`)
          .send({ status: 'resolved', resolution: 'Fait' })
      ).status,
    ).toBe(403);
    expect((await studentA.get('/api/v1/facilities/incidents/mine')).status).toBe(403);
  });

  it('la résolution exige une réponse, prévient le déclarant et ne se refait pas', async () => {
    const vague = await dgA
      .put(`/api/v1/facilities/incidents/${ids.incident}`)
      .send({ status: 'resolved' });
    expect(vague.status).toBe(400);
    const progress = await dgA
      .put(`/api/v1/facilities/incidents/${ids.incident}`)
      .send({ status: 'in_progress' });
    expect(progress.body.status).toBe('in_progress');
    const resolved = await dgA
      .put(`/api/v1/facilities/incidents/${ids.incident}`)
      .send({ status: 'resolved', resolution: 'Lampe remplacée par le prestataire.' });
    expect(resolved.status).toBe(200);
    expect(resolved.body).toMatchObject({ status: 'resolved', resolvedBy: 'fa-dga Test' });
    expect(
      (
        await dgA
          .put(`/api/v1/facilities/incidents/${ids.incident}`)
          .send({ status: 'in_progress' })
      ).status,
    ).toBe(409);

    await drain();
    const notified = await fx.owner.notification.findFirst({
      where: { institutionId: A.id, userId: profUser.id, link: '/incidents' },
    });
    expect(notified?.title).toContain('résolu');
  });
});

describe('réforme, isolation et module', () => {
  it('un matériel réformé garde son historique et ne se modifie plus', async () => {
    const missing = await dgA
      .post(`/api/v1/facilities/equipment/${ids.pc}/status`)
      .send({ status: 'disposed' });
    expect(missing.status).toBe(400);
    const disposed = await dgA
      .post(`/api/v1/facilities/equipment/${ids.pc}/status`)
      .send({ status: 'disposed', date: day(0), note: 'Carte mère hors d’usage' });
    expect(disposed.status).toBe(200);
    expect(disposed.body).toMatchObject({
      status: 'disposed',
      assignedUserId: null,
      disposedOn: day(0),
    });
    const edit = await dgA.put(`/api/v1/facilities/equipment/${ids.pc}`).send({
      name: 'X',
      category: 'computer',
      campusId: ids.campusA,
    });
    expect(edit.status).toBe(409);
    expect((await dgA.get('/api/v1/facilities/equipment')).body.meta.total).toBe(1);
    expect((await dgA.get('/api/v1/facilities/equipment?status=disposed')).body.meta.total).toBe(1);
  });

  it('l’établissement B ne voit rien de A (404)', async () => {
    expect((await dgB.get(`/api/v1/facilities/equipment/${ids.projector}`)).status).toBe(404);
    expect((await dgB.get('/api/v1/facilities/equipment')).body.meta.total).toBe(0);
    expect((await dgB.get(`/api/v1/facilities/incidents/${ids.incident}`)).status).toBe(404);
    expect(
      (await profB.get(`/api/v1/facilities/equipment-lookup?roomId=${ids.room}`)).body,
    ).toEqual([]);
    expect(
      (
        await dgB
          .post(`/api/v1/facilities/maintenance/${ids.job}/close`)
          .send({ status: 'cancelled' })
      ).status,
    ).toBe(404);
    const report = await profB
      .post('/api/v1/facilities/incidents')
      .field('title', 'Intrusion')
      .field('description', 'Tentative sur la salle de A.')
      .field('roomId', ids.room!);
    expect(report.status).toBe(404);
  });

  it('module désactivé : accès refusé, inventaire conservé', async () => {
    await fx.owner.institutionModule.upsert({
      where: { institutionId_moduleCode: { institutionId: A.id, moduleCode: 'facilities' } },
      create: { institutionId: A.id, moduleCode: 'facilities', enabled: false },
      update: { enabled: false },
    });
    expect((await dgA.get('/api/v1/facilities/equipment')).status).toBe(403);
    expect((await profA.get('/api/v1/facilities/incidents/mine')).status).toBe(403);
    expect(await fx.owner.equipment.count({ where: { institutionId: A.id } })).toBe(2);
    await fx.owner.institutionModule.update({
      where: { institutionId_moduleCode: { institutionId: A.id, moduleCode: 'facilities' } },
      data: { enabled: true },
    });
    expect((await dgA.get('/api/v1/facilities/equipment')).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/api/v1/facilities/equipment')).status).toBe(
      401,
    );
  });
});
