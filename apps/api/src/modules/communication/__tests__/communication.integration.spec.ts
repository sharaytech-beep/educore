/**
 * Communication et notifications (module 16), sur PostgreSQL : événement métier → notification interne et envoi
 * externe en file, tuteur sans droit « finances » exclu, préférences respectées sauf événement obligatoire, reprises
 * de la file (échec passager, échec définitif, canal indisponible, relance manuelle), modèles personnalisés (variable
 * inconnue refusée, aperçu, retour au modèle par défaut), annonces ciblées (policy enseignant), messagerie (contacts
 * autorisés), isolation des établissements et permissions.
 */
import type { INestApplication } from '@nestjs/common';
import type { ExternalChannel } from '@educore/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';
import { runWithContext } from '../../../core/context/request-context';
import { PrismaService } from '../../../core/database/prisma.service';
import { DomainEventsService } from '../../../core/events/domain-events.service';
import {
  ChannelError,
  type NotificationChannelAdapter,
  type OutboundMessage,
} from '../../../integrations/notifications/notification-channel';
import { NotificationChannels } from '../../../integrations/notifications/notification-channels';
import { DeliveryWorker } from '../delivery.worker';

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
let studentA: Agent;
let guardianOkA: Agent;
let guardianNoA: Agent;
let dgB: Agent;
const ids: Record<string, string> = {};
const emails: Record<string, string> = {};

/** Fournisseur simulé : enregistre les messages, échoue sur demande (passager ou définitif). */
class FakeChannel implements NotificationChannelAdapter {
  sent: OutboundMessage[] = [];
  /** Échecs à produire, par adresse (les autres fichiers de tests partagent la file). */
  failures = new Map<string, ('transient' | 'permanent')[]>();
  constructor(readonly channel: ExternalChannel) {}
  status() {
    return { available: true, reason: null };
  }
  async send(message: OutboundMessage) {
    const failure = this.failures.get(message.to)?.shift();
    if (failure) throw new ChannelError(`échec ${failure}`, failure === 'permanent');
    this.sent.push(message);
    return { providerMessageId: `msg-${this.sent.length}` };
  }
}
const email = new FakeChannel('email');
const sms = new FakeChannel('sms');

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

async function drain(): Promise<void> {
  for (let k = 0; k < 200; k += 1) {
    await app.get(DomainEventsService).drain();
    const pending = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, processedAt: null, nextAttemptAt: { lte: new Date() } },
    });
    if (pending === 0) return;
    await new Promise((done) => setTimeout(done, 50));
  }
}

/** Publie un événement métier dans l'établissement A puis le distribue. */
async function publish(type: string, payload: object): Promise<string> {
  const id = await runWithContext({ institutionId: A.id }, async () =>
    app.get(PrismaService).tx((tx) => app.get(DomainEventsService).publish(tx, type, payload)),
  );
  await drain();
  return id;
}

/** Notifications d'un compte (espaces fines insécables des montants ramenées à des espaces). */
const notes = async (userId: string | undefined, category: string) =>
  (
    await fx.owner.notification.findMany({
      where: { userId: userId!, category },
      orderBy: { createdAt: 'asc' },
    })
  ).map((n) => ({ ...n, title: plain(n.title), body: n.body === null ? null : plain(n.body) }));
const plain = (text: string) => text.replace(/\u202f/g, ' ');
const deliveries = (sourceId: string) =>
  fx.owner.notificationDelivery.findMany({ where: { sourceId }, orderBy: { createdAt: 'asc' } });

beforeAll(async () => {
  app = await createTestApp(env, mail);
  app.get(NotificationChannels).use(email);
  app.get(NotificationChannels).use(sms);
  A = await fx.institution('ComA');
  B = await fx.institution('ComB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('co-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  const profUser = await fx.user('co-prof', role(A, 'teacher'));
  profA = await signIn(app, fx, profUser);
  const studentUser = await fx.user('co-etu', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);
  const gOk = await fx.user('co-tut-ok', role(A, 'guardian'));
  guardianOkA = await signIn(app, fx, gOk);
  const gNo = await fx.user('co-tut-no', role(A, 'guardian'));
  guardianNoA = await signIn(app, fx, gNo);
  dgB = await signIn(
    app,
    fx,
    await fx.user('co-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  Object.assign(ids, {
    profUser: profUser.id,
    studentUser: studentUser.id,
    gOkUser: gOk.id,
    gNoUser: gNo.id,
  });

  ids.year = (
    await dgA
      .post('/api/v1/academic-years')
      .send({ name: 'Année courante', startDate: day(-200), endDate: day(200) })
  ).body.id;
  await dgA.post(`/api/v1/academic-years/${ids.year}/set-current`);
  const degree = await dgA.post('/api/v1/degrees').send({
    code: 'LIC',
    name: 'Licence',
    system: 'lmd',
    periodKind: 'semester',
    periodsPerLevel: 2,
  });
  ids.program = (
    await dgA.post('/api/v1/programs').send({
      degreeId: degree.body.id,
      code: 'LSIO',
      name: 'Sciences infirmières',
      type: 'professional',
    })
  ).body.id;
  ids.level = (
    await dgA
      .post(`/api/v1/programs/${ids.program}/levels`)
      .send({ code: 'L1', name: 'L1', rank: 1 })
  ).body.id;
  for (const key of ['class', 'class2']) {
    ids[key] = (
      await dgA.post('/api/v1/classes').send({
        academicYearId: ids.year,
        programId: ids.program,
        levelId: ids.level,
        code: key.toUpperCase(),
        name: key === 'class' ? 'LSIO 1 A' : 'LSIO 1 B',
        capacity: 100,
      })
    ).body.id;
  }
  ids.subject = (
    await dgA
      .post('/api/v1/subjects')
      .send({ code: 'ANA1', name: 'Anatomie', courseTypes: ['lecture'] })
  ).body.id;
  ids.teacher = (
    await dgA
      .post('/api/v1/teachers')
      .send({ userId: profUser.id, firstName: 'Ousmane', lastName: 'Sy' })
  ).body.id;
  const assignment = await dgA.post('/api/v1/teaching-assignments').send({
    teacherId: ids.teacher,
    classId: ids.class,
    subjectId: ids.subject,
    courseType: 'lecture',
    plannedHours: 30,
  });
  expect(assignment.status).toBe(201);

  emails.student = fx.email('co-etu-dossier');
  const s = await dgA.post('/api/v1/students').send({
    student: {
      lastName: 'Diop',
      firstName: 'Awa',
      sex: 'F',
      email: emails.student,
      phone: '77 123 45 67',
    },
    enrollment: {
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      classId: ids.class,
    },
  });
  expect(s.status).toBe(201);
  ids.student = s.body.id;
  await fx.owner.student.update({ where: { id: ids.student }, data: { userId: studentUser.id } });

  emails.gOk = fx.email('co-tut-ok-dossier');
  emails.gNo = fx.email('co-tut-no-dossier');
  for (const [key, userId, finance] of [
    ['gOk', gOk.id, true],
    ['gNo', gNo.id, false],
  ] as const) {
    const link = await dgA.post(`/api/v1/students/${ids.student}/guardians`).send({
      guardian: { firstName: key, lastName: 'Parent', email: emails[key]! },
      relationship: 'mother',
      canViewFinance: finance,
    });
    expect(link.status).toBe(201);
    await fx.owner.guardian.updateMany({ where: { email: emails[key]! }, data: { userId } });
  }
  await drain();
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('événements métier → destinataires', () => {
  it('paiement reçu : étudiant et tuteur autorisé notifiés, tuteur sans droit « finances » exclu', async () => {
    const eventId = await publish('finance.payment_received', {
      paymentId: ids.student,
      reference: 'REC-2026-000001',
      studentId: ids.student,
      amount: '150000',
      studentBalance: '350000',
      paidOn: day(0),
    });
    const [forStudent] = await notes(ids.studentUser, 'finance.payment_received');
    expect(forStudent).toMatchObject({ title: 'Paiement reçu : 150 000 FCFA' });
    expect(forStudent!.body).toContain('350 000');
    expect(forStudent!.link).toBe('/etudiant/finances');
    const forGuardian = await notes(ids.gOkUser, 'finance.payment_received');
    expect(forGuardian).toHaveLength(1);
    // Chaque destinataire reçoit le lien de son portail (module 17).
    expect(forGuardian[0]!.link).toBe(`/parent/finances?enfant=${ids.student}`);
    expect(await notes(ids.gNoUser, 'finance.payment_received')).toHaveLength(0);

    const queued = await deliveries(eventId);
    const addresses = queued.map((d) => `${d.channel}:${d.address}`);
    expect(addresses).toEqual(
      expect.arrayContaining([`email:${emails.student}`, `email:${emails.gOk}`]),
    );
    expect(addresses).not.toContain(`email:${emails.gNo}`);
    expect(addresses).toContain('sms:+221771234567');
    expect(queued.every((d) => d.status === 'pending')).toBe(true);
  });

  it('inscription validée : tous les tuteurs, variables de l’étudiant rendues', async () => {
    // L'événement de la création du dossier a pu être distribué (par une autre application de test qui partage la
    // base) avant le rattachement des tuteurs : on publie donc une inscription ici, tuteurs déjà liés.
    const before = (await notes(ids.gNoUser, 'students.enrollment_created')).length;
    await publish('students.enrollment_created', {
      enrollmentId: ids.student,
      studentId: ids.student,
      programId: ids.program,
      levelId: ids.level,
      academicYearId: ids.year,
      type: 'first',
      isSecondary: false,
    });
    const notesOk = (await notes(ids.gNoUser, 'students.enrollment_created')).slice(before);
    expect(notesOk).toHaveLength(1);
    expect(notesOk[0]!.link).toBe(`/parent?enfant=${ids.student}`);
    expect(notesOk[0]!.body).toContain('Awa DIOP');
    expect(notesOk[0]!.body).toContain('Sciences infirmières');
  });

  it('modification d’emploi du temps : étudiants de la classe et enseignant', async () => {
    await publish('schedule.changed', {
      change: 'cancelled',
      classId: ids.class,
      sessionIds: ['x'],
      teacherIds: [ids.teacher],
    });
    expect(await notes(ids.studentUser, 'schedule.changed')).toHaveLength(1);
    expect(await notes(ids.profUser, 'schedule.changed')).toHaveLength(1);
  });
});

describe('préférences', () => {
  it('un canal refusé n’est plus utilisé ; un événement obligatoire ignore les préférences', async () => {
    const prefs = await guardianOkA.get('/api/v1/communication/preferences');
    expect(prefs.status).toBe(200);
    const overdue = prefs.body.find(
      (p: { eventKey: string }) => p.eventKey === 'finance.payment_overdue',
    );
    expect(overdue.mandatory).toBe(true);

    const saved = await guardianOkA.put('/api/v1/communication/preferences').send({
      preferences: [
        { eventKey: 'finance.payment_received', channel: 'in_app', enabled: false },
        { eventKey: 'finance.payment_received', channel: 'email', enabled: false },
        { eventKey: 'finance.payment_overdue', channel: 'in_app', enabled: false },
      ],
    });
    expect(saved.status).toBe(200);
    const received = saved.body.find(
      (p: { eventKey: string }) => p.eventKey === 'finance.payment_received',
    );
    expect(received.channels).toEqual(
      expect.arrayContaining([
        { channel: 'in_app', enabled: false },
        { channel: 'email', enabled: false },
      ]),
    );

    const eventId = await publish('finance.payment_received', {
      paymentId: ids.student,
      reference: 'REC-2026-000002',
      studentId: ids.student,
      amount: '10000',
    });
    expect(await notes(ids.gOkUser, 'finance.payment_received')).toHaveLength(1);
    expect((await deliveries(eventId)).map((d) => d.address)).not.toContain(emails.gOk);

    await publish('finance.payment_overdue', {
      studentId: ids.student,
      invoiceNumber: 'FAC-2026-000001',
      dueDate: day(-10),
      remaining: '200000',
      daysLate: 10,
    });
    const overdueNotes = await notes(ids.gOkUser, 'finance.payment_overdue');
    expect(overdueNotes).toHaveLength(1);
    expect(overdueNotes[0]!.body).toContain('FAC-2026-000001');
  });
});

describe('file d’envoi', () => {
  it('échec passager repris, échec définitif abandonné, canal indisponible non envoyé, relance manuelle', async () => {
    const worker = app.get(DeliveryWorker);
    // Envois antérieurs à ces adresses : partis d'abord, l'échec simulé ne vise que le nouvel envoi.
    await worker.drain();
    const eventId = await publish('finance.payment_received', {
      paymentId: ids.student,
      reference: 'REC-2026-000003',
      studentId: ids.student,
      amount: '25000',
    });
    const [first] = (await deliveries(eventId)).filter((d) => d.address === emails.student);
    expect(first).toBeDefined();
    email.failures.set(emails.student!, ['transient']);
    await worker.drain();
    let row = await fx.owner.notificationDelivery.findUniqueOrThrow({ where: { id: first!.id } });
    expect(row).toMatchObject({ status: 'pending', attempts: 1, lastError: 'échec transient' });
    expect(row.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 30_000);

    await fx.owner.notificationDelivery.update({
      where: { id: first!.id },
      data: { nextAttemptAt: new Date() },
    });
    await worker.drain();
    row = await fx.owner.notificationDelivery.findUniqueOrThrow({ where: { id: first!.id } });
    expect(row).toMatchObject({ status: 'sent', attempts: 2, lastError: null });
    const message = [...email.sent].reverse().find((m) => m.to === emails.student);
    expect(message?.subject).toContain('paiement reçu');
    expect(plain(message?.html ?? '')).toContain('25 000');

    await fx.owner.notificationDelivery.update({
      where: { id: first!.id },
      data: { status: 'pending', sentAt: null, nextAttemptAt: new Date() },
    });
    email.failures.set(emails.student!, ['permanent']);
    await worker.drain();
    row = await fx.owner.notificationDelivery.findUniqueOrThrow({ where: { id: first!.id } });
    expect(row).toMatchObject({ status: 'failed', lastError: 'échec permanent' });

    const retried = await dgA.post(`/api/v1/communication/deliveries/${first!.id}/retry`);
    expect(retried.status).toBe(200);
    await worker.drain();
    row = await fx.owner.notificationDelivery.findUniqueOrThrow({ where: { id: first!.id } });
    expect(row.status).toBe('sent');
    expect((await dgA.post(`/api/v1/communication/deliveries/${first!.id}/retry`)).status).toBe(
      409,
    );

    // Canal sans fournisseur : non envoyé, avec la raison.
    const channels = app.get(NotificationChannels);
    channels.use({
      channel: 'sms',
      status: () => ({ available: false, reason: 'Aucun fournisseur SMS choisi (SMS_PROVIDER).' }),
      send: () => Promise.reject(new Error('indisponible')),
    });
    const [smsRow] = (await deliveries(eventId)).filter((d) => d.channel === 'sms');
    await fx.owner.notificationDelivery.update({
      where: { id: smsRow!.id },
      data: { status: 'pending', sentAt: null, nextAttemptAt: new Date() },
    });
    await worker.drain();
    expect(
      await fx.owner.notificationDelivery.findUniqueOrThrow({ where: { id: smsRow!.id } }),
    ).toMatchObject({
      status: 'skipped',
      lastError: 'Aucun fournisseur SMS choisi (SMS_PROVIDER).',
    });
    channels.use(sms);

    const log = await dgA.get('/api/v1/communication/deliveries?status=sent&channel=email');
    expect(log.status).toBe(200);
    expect(log.body.data.map((d: { id: string }) => d.id)).toContain(first!.id);
    expect((await profA.get('/api/v1/communication/deliveries')).status).toBe(403);
  });
});

describe('modèles', () => {
  it('variable inconnue refusée, personnalisation utilisée, aperçu, retour au modèle par défaut', async () => {
    const events = await dgA.get('/api/v1/communication/events');
    expect(events.status).toBe(200);
    const received = events.body.find((e: { key: string }) => e.key === 'finance.payment_received');
    expect(received.variables.map((v: { key: string }) => v.key)).toEqual(
      expect.arrayContaining(['prenom', 'montant', 'solde']),
    );

    const bad = await dgA
      .put('/api/v1/communication/templates/finance.payment_received/in_app')
      .send({ subject: 'Reçu', body: 'Merci {{inconnue}}', active: true });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('UNKNOWN_TEMPLATE_VARIABLES');

    const saved = await dgA
      .put('/api/v1/communication/templates/finance.payment_received/in_app')
      .send({
        subject: 'Merci {{prenom}}',
        body: 'Versement de {{montant}} FCFA reçu.',
        active: true,
      });
    expect(saved.status).toBe(200);
    expect(
      saved.body.templates.find((t: { channel: string }) => t.channel === 'in_app'),
    ).toMatchObject({
      customized: true,
      body: 'Versement de {{montant}} FCFA reçu.',
    });

    await publish('finance.payment_received', {
      paymentId: ids.student,
      reference: 'REC-2026-000004',
      studentId: ids.student,
      amount: '5000',
    });
    const last = (await notes(ids.studentUser, 'finance.payment_received')).at(-1);
    expect(last).toMatchObject({ title: 'Merci Awa', body: 'Versement de 5 000 FCFA reçu.' });

    const preview = await dgA
      .post('/api/v1/communication/templates/finance.payment_received/email/preview')
      .send({ subject: 'Bonjour {{prenom}}', body: '{{montant}} reçus {{oups}}' });
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({ subject: 'Bonjour Awa', unknown: ['oups'] });

    const mandatoryOff = await dgA
      .put('/api/v1/communication/templates/finance.payment_overdue/in_app')
      .send({ subject: 'Retard', body: 'Retard', active: false });
    expect(mandatoryOff.status).toBe(400);

    const reset = await dgA.delete(
      '/api/v1/communication/templates/finance.payment_received/in_app',
    );
    expect(reset.status).toBe(200);
    expect(
      reset.body.templates.find((t: { channel: string }) => t.channel === 'in_app').customized,
    ).toBe(false);

    expect((await profA.get('/api/v1/communication/events')).status).toBe(403);
    expect(
      (await dgB.get('/api/v1/communication/events')).body
        .find((e: { key: string }) => e.key === 'finance.payment_received')
        .templates.every((t: { customized: boolean }) => !t.customized),
    ).toBe(true);
  });
});

describe('annonces', () => {
  it('ciblage par classe, lecture par le destinataire, policy enseignant, retrait motivé', async () => {
    const published = await dgA.post('/api/v1/communication/announcements').send({
      title: 'Réunion des parents',
      body: 'Samedi à 10 h, amphithéâtre.',
      scope: 'class',
      scopeId: ids.class,
      audience: 'everyone',
      channels: ['email'],
    });
    expect(published.status).toBe(201);
    // Étudiant, deux tuteurs, enseignant de la classe.
    expect(published.body).toMatchObject({
      scopeName: 'LSIO 1 A',
      recipientCount: 4,
      withdrawn: false,
    });
    ids.announcement = published.body.id;

    const inbox = await studentA.get('/api/v1/communication/announcements');
    expect(inbox.body.data.map((a: { id: string }) => a.id)).toContain(ids.announcement);
    expect(
      (await studentA.get('/api/v1/communication/summary')).body.unreadAnnouncements,
    ).toBeGreaterThan(0);
    const read = await studentA.get(`/api/v1/communication/announcements/${ids.announcement}`);
    expect(read.status).toBe(200);
    expect(read.body.can.withdraw).toBe(false);
    expect((await guardianNoA.get('/api/v1/communication/announcements')).body.data).toHaveLength(
      1,
    );

    const targets = await profA.get('/api/v1/communication/announcements/targets');
    expect(targets.body).toMatchObject({ full: false, campuses: [], programs: [] });
    expect(targets.body.classes.map((c: { id: string }) => c.id)).toEqual([ids.class]);
    const allTargets = await dgA.get('/api/v1/communication/announcements/targets');
    expect(allTargets.body.full).toBe(true);
    expect(allTargets.body.classes).toHaveLength(2);

    const otherClass = await profA.post('/api/v1/communication/announcements').send({
      title: 'Devoir',
      body: 'À rendre lundi.',
      scope: 'class',
      scopeId: ids.class2,
      audience: 'students',
      channels: [],
    });
    expect(otherClass.status).toBe(403);
    const toStaff = await profA.post('/api/v1/communication/announcements').send({
      title: 'Info',
      body: 'Texte',
      scope: 'class',
      scopeId: ids.class,
      audience: 'staff',
      channels: [],
    });
    expect(toStaff.status).toBe(403);
    const own = await profA.post('/api/v1/communication/announcements').send({
      title: 'Devoir',
      body: 'À rendre lundi.',
      scope: 'class',
      scopeId: ids.class,
      audience: 'students',
      channels: [],
    });
    expect(own.status).toBe(201);
    expect(own.body.recipientCount).toBe(1);
    const mine = await profA.get('/api/v1/communication/announcements/manage');
    expect(mine.body.data.map((a: { id: string }) => a.id)).toEqual([own.body.id]);
    expect((await studentA.post('/api/v1/communication/announcements').send({})).status).toBe(403);

    expect(
      (
        await profA
          .post(`/api/v1/communication/announcements/${ids.announcement}/withdraw`)
          .send({ reason: 'x' })
      ).status,
    ).toBe(404);
    const withdrawn = await dgA
      .post(`/api/v1/communication/announcements/${ids.announcement}/withdraw`)
      .send({ reason: 'Date reportée.' });
    expect(withdrawn.body).toMatchObject({ withdrawn: true, withdrawReason: 'Date reportée.' });
    expect(
      (await studentA.get(`/api/v1/communication/announcements/${ids.announcement}`)).status,
    ).toBe(404);
    expect(await fx.owner.announcement.count({ where: { id: ids.announcement } })).toBe(1);
  });
});

describe('messagerie', () => {
  it('contacts autorisés, conversation, réponse, non-lus ; un tiers ne voit rien', async () => {
    const contacts = await studentA.get('/api/v1/communication/contacts');
    expect(contacts.status).toBe(200);
    const reachable = contacts.body.map((c: { userId: string }) => c.userId);
    expect(reachable).toEqual(expect.arrayContaining([ids.profUser]));
    expect(reachable).not.toContain(ids.gNoUser);

    const refused = await studentA.post('/api/v1/communication/conversations').send({
      subject: 'Bonjour',
      participantIds: [ids.gNoUser],
      body: 'Test',
    });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('CONTACT_NOT_ALLOWED');

    const created = await studentA.post('/api/v1/communication/conversations').send({
      subject: 'Stage',
      participantIds: [ids.profUser],
      body: 'Bonjour, pouvez-vous valider ma convention ?',
    });
    expect(created.status).toBe(201);
    ids.conversation = created.body.id;
    expect(await notes(ids.profUser, 'communication.message')).toHaveLength(1);
    expect((await profA.get('/api/v1/communication/summary')).body.unreadMessages).toBe(1);

    const list = await profA.get('/api/v1/communication/conversations');
    expect(list.body.data[0]).toMatchObject({ id: ids.conversation, unread: 1, subject: 'Stage' });
    const replied = await profA
      .post(`/api/v1/communication/conversations/${ids.conversation}/messages`)
      .send({ body: 'Oui, passez demain.' });
    expect(replied.status).toBe(201);
    expect(replied.body.messages).toHaveLength(2);
    expect((await profA.get('/api/v1/communication/summary')).body.unreadMessages).toBe(0);
    expect((await studentA.get('/api/v1/communication/summary')).body.unreadMessages).toBe(1);

    expect(
      (await guardianOkA.get(`/api/v1/communication/conversations/${ids.conversation}`)).status,
    ).toBe(404);
    expect(
      (
        await guardianOkA
          .post(`/api/v1/communication/conversations/${ids.conversation}/messages`)
          .send({ body: 'Intrusion' })
      ).status,
    ).toBe(404);
  });
});

describe('isolation des établissements', () => {
  it('un responsable de B ne voit ni annonce, ni conversation, ni envoi de A', async () => {
    expect((await dgB.get(`/api/v1/communication/announcements/${ids.announcement}`)).status).toBe(
      404,
    );
    expect((await dgB.get(`/api/v1/communication/conversations/${ids.conversation}`)).status).toBe(
      404,
    );
    const log = await dgB.get('/api/v1/communication/deliveries?pageSize=100');
    expect(log.status).toBe(200);
    expect(
      log.body.data.filter((d: { address: string }) => d.address === emails.student),
    ).toHaveLength(0);
    const [delivery] = await fx.owner.notificationDelivery.findMany({
      where: { institutionId: A.id },
      take: 1,
    });
    expect((await dgB.post(`/api/v1/communication/deliveries/${delivery!.id}/retry`)).status).toBe(
      404,
    );
    const contacts = await dgB.get('/api/v1/communication/contacts?q=co-etu');
    expect(contacts.body).toHaveLength(0);
    expect((await dgB.get('/api/v1/communication/announcements/manage')).body.data).toHaveLength(0);
  });
});
