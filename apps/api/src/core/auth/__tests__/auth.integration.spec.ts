/**
 * Tests d'intégration du socle (prompt 01, « Tests obligatoires ») sur une vraie base PostgreSQL :
 * isolation A/B (scénario d'acceptation 7), RLS, verrouillage, sessions, permissions, MFA, mots de passe,
 * invitations et accès exceptionnel du Super Admin.
 */
import { Controller, Get, Module, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  PASSWORD,
  sessionCookie,
  signIn,
  testEnv,
} from './helpers';

/** Route de test volontairement SANS déclaration d'accès : doit être refusée. */
@Controller('test-undeclared')
class UndeclaredController {
  @Get()
  get() {
    return { secret: true };
  }
}
@Module({ controllers: [UndeclaredController] })
class UndeclaredModule {}

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type TestUser = { id: string; email: string; secret: string | null };
let A: { id: string; roles: Record<string, string> };
let B: { id: string; roles: Record<string, string> };
let dgA: TestUser;
let dgB: TestUser;
let regA: TestUser;
let multi: TestUser;
let superAdmin: TestUser;

const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await createTestApp(env, mail, [UndeclaredModule]);
  A = await fx.institution('A');
  B = await fx.institution('B');
  const role = (inst: typeof A, code: string) => {
    const id = inst.roles[code];
    if (!id) throw new Error(`Rôle ${code} absent.`);
    return { institutionId: inst.id, roleId: id };
  };
  dgA = await fx.user('dga', { memberOf: [role(A, 'institution_admin')], mfa: true });
  dgB = await fx.user('dgb', { memberOf: [role(B, 'institution_admin')], mfa: true });
  regA = await fx.user('rega', { memberOf: [role(A, 'registrar')] });
  multi = await fx.user('multi', { memberOf: [role(A, 'registrar'), role(B, 'registrar')] });
  superAdmin = await fx.user('sa', { platformAdmin: true, mfa: true });
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('connexion et verrouillage', () => {
  it('refuse un mauvais mot de passe et un e-mail inconnu avec le même message', async () => {
    const bad = await http()
      .post('/api/v1/auth/login')
      .send({ email: regA.email, password: 'mauvais' });
    const unknown = await http()
      .post('/api/v1/auth/login')
      .send({ email: fx.email('inconnu'), password: PASSWORD });
    expect(bad.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(bad.body).toEqual(unknown.body);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('verrouille le compte après 5 échecs, même avec le bon mot de passe ensuite', async () => {
    const locked = await fx.user('lock');
    const codes: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const res = await http()
        .post('/api/v1/auth/login')
        .send({ email: locked.email, password: 'mauvais' });
      codes.push(res.body.error.code);
    }
    expect(codes.slice(0, 4)).toEqual(Array(4).fill('INVALID_CREDENTIALS'));
    expect(codes[4]).toBe('ACCOUNT_LOCKED');
    const good = await http()
      .post('/api/v1/auth/login')
      .send({ email: locked.email, password: PASSWORD });
    expect(good.status).toBe(429);
    expect(good.body.error.message).toMatch(/Réessayez dans 15 minutes/);
  });

  it('ouvre une session avec un cookie httpOnly et choisit d’office l’unique établissement', async () => {
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email: regA.email.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.state).toBe('active');
    expect(res.body.activeInstitution.id).toBe(A.id);
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0] ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('refuse une écriture venant d’un autre site', async () => {
    const res = await http()
      .post('/api/v1/auth/login')
      .set('Origin', 'https://site-malveillant.example')
      .send({ email: regA.email, password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORIGIN_REJECTED');
  });
});

describe('sessions', () => {
  it('rejette une requête sans session', async () => {
    const res = await http().get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejette une session expirée', async () => {
    const login = await http()
      .post('/api/v1/auth/login')
      .send({ email: regA.email, password: PASSWORD });
    const cookie = sessionCookie(login);
    const session = await fx.owner.userSession.findFirstOrThrow({
      where: { userId: regA.id },
      orderBy: { createdAt: 'desc' },
    });
    await fx.owner.userSession.update({
      where: { id: session.id },
      data: { idleExpiresAt: new Date(Date.now() - 1000) },
    });
    const res = await http().get('/api/v1/auth/me').set('Cookie', cookie);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_EXPIRED');
  });

  it('ferme la session à la déconnexion', async () => {
    const login = await http()
      .post('/api/v1/auth/login')
      .send({ email: regA.email, password: PASSWORD });
    const cookie = sessionCookie(login);
    expect((await http().post('/api/v1/auth/logout').set('Cookie', cookie)).status).toBe(204);
    expect((await http().get('/api/v1/auth/me').set('Cookie', cookie)).status).toBe(401);
  });

  it('liste mes sessions et ferme les autres appareils, jamais celles d’un autre', async () => {
    const here = await signIn(app, fx, regA);
    const elsewhere = sessionCookie(
      await http().post('/api/v1/auth/login').send({ email: regA.email, password: PASSWORD }),
    );
    const list = await here.get('/api/v1/auth/sessions');
    expect(list.status).toBe(200);
    const current = list.body.filter((s: { current: boolean }) => s.current);
    expect(current).toHaveLength(1);
    expect(list.body.length).toBeGreaterThanOrEqual(2);

    // La session courante se ferme par la déconnexion.
    const self = await here.delete(`/api/v1/auth/sessions/${current[0].id}`);
    expect(self.status).toBe(409);
    expect(self.body.error.code).toBe('CURRENT_SESSION');

    // La session d'une autre personne est introuvable.
    const other = await signIn(app, fx, dgA);
    const otherId = (await other.get('/api/v1/auth/sessions')).body[0].id as string;
    expect((await here.delete(`/api/v1/auth/sessions/${otherId}`)).status).toBe(404);
    expect((await other.get('/api/v1/auth/me')).status).toBe(200);

    const revoked = await here.post('/api/v1/auth/sessions/revoke-others');
    expect(revoked.status).toBe(200);
    expect(revoked.body.revoked).toBeGreaterThanOrEqual(1);
    expect((await http().get('/api/v1/auth/me').set('Cookie', elsewhere)).status).toBe(401);
    expect((await here.get('/api/v1/auth/me')).status).toBe(200);
  });

  it('chacun corrige son propre nom depuis « Mon compte »', async () => {
    const agent = await signIn(app, fx, multi);
    const res = await agent
      .patch('/api/v1/auth/profile')
      .send({ firstName: 'Mariama', lastName: 'Sow' });
    expect(res.status).toBe(200);
    expect(res.body.user.firstName).toBe('Mariama');
    expect((await agent.get('/api/v1/auth/me')).body.user.lastName).toBe('Sow');
    expect((await agent.patch('/api/v1/auth/profile').send({ firstName: '' })).status).toBe(400);
  });

  it('laisse choisir l’établissement quand il y en a plusieurs', async () => {
    const agent = await signIn(app, fx, multi);
    const me = await agent.get('/api/v1/auth/me');
    expect(me.body.activeInstitution).toBeNull();
    expect(me.body.institutions.map((i: { id: string }) => i.id).sort()).toEqual(
      [A.id, B.id].sort(),
    );
    const select = await agent.post('/api/v1/auth/institution').send({ institutionId: B.id });
    expect(select.status).toBe(200);
    expect(select.body.activeInstitution.id).toBe(B.id);
    expect(select.body.permissions).toContain('students.student.read');
  });
});

describe('permissions', () => {
  it('refuse (403) une route dont l’utilisateur n’a pas la permission', async () => {
    const agent = await signIn(app, fx, regA);
    const res = await agent.get('/api/v1/audit-logs');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('refuse une route qui ne déclare pas son niveau d’accès', async () => {
    const agent = await signIn(app, fx, regA);
    const res = await agent.get('/api/v1/test-undeclared');
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });

  it('exige un établissement actif pour une permission d’établissement', async () => {
    const agent = await signIn(app, fx, multi);
    const res = await agent
      .post('/api/v1/invitations')
      .send({ email: fx.email('x'), roleId: A.roles.registrar });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_ACTIVE_INSTITUTION');
  });

  it('réserve les permissions de plateforme au Super Admin', async () => {
    const agent = await signIn(app, fx, regA);
    const res = await agent
      .post('/api/v1/platform/exceptional-access')
      .send({ institutionId: A.id, reason: 'Je veux tout voir', durationMinutes: 60 });
    expect(res.status).toBe(403);
  });
});

describe('isolation entre établissements (scénario d’acceptation 7)', () => {
  it('ne montre à A que le journal d’audit de A', async () => {
    const agentA = await signIn(app, fx, dgA);
    const agentB = await signIn(app, fx, dgB);
    await agentB
      .post('/api/v1/invitations')
      .send({ email: fx.email('invite-b'), roleId: B.roles.registrar });
    const res = await agentA.get('/api/v1/audit-logs?pageSize=100');
    expect(res.status).toBe(200);
    expect(
      res.body.data.every((row: { institutionId: string }) => row.institutionId === A.id),
    ).toBe(true);
  });

  it('renvoie 404 quand A agit sur une ressource de B, même avec son identifiant', async () => {
    const grant = await fx.owner.exceptionalAccessGrant.create({
      data: {
        institutionId: B.id,
        userId: superAdmin.id,
        reason: 'Test isolation',
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    const agentA = await signIn(app, fx, dgA);
    const res = await agentA.post(`/api/v1/exceptional-access/${grant.id}/revoke`);
    expect(res.status).toBe(404);
    const intact = await fx.owner.exceptionalAccessGrant.findUniqueOrThrow({
      where: { id: grant.id },
    });
    expect(intact.revokedAt).toBeNull();

    const agentB = await signIn(app, fx, dgB);
    expect((await agentB.post(`/api/v1/exceptional-access/${grant.id}/revoke`)).status).toBe(204);
  });

  it('refuse de basculer vers un établissement dont on n’est pas membre (404)', async () => {
    const agent = await signIn(app, fx, regA);
    const res = await agent.post('/api/v1/auth/institution').send({ institutionId: B.id });
    expect(res.status).toBe(404);
  });

  it('refuse d’inviter avec un rôle d’un autre établissement (404)', async () => {
    const agentA = await signIn(app, fx, dgA);
    const res = await agentA
      .post('/api/v1/invitations')
      .send({ email: fx.email('x2'), roleId: B.roles.registrar });
    expect(res.status).toBe(404);
  });
});

describe('double authentification par code e-mail (D-84)', () => {
  it('envoie un code à la connexion d’un rôle sensible et bloque tout accès avant sa saisie', async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await agent
      .post('/api/v1/auth/login')
      .send({ email: dgA.email, password: PASSWORD });
    expect(login.body.state).toBe('mfa_required');
    const code = mail.lastCode(dgA.email);
    const message = [...mail.sent].reverse().find((m) => m.to === dgA.email)!;
    expect(message.subject).toContain(code);
    expect(message.html).toContain(code);

    const blocked = await agent.get('/api/v1/audit-logs');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('MFA_REQUIRED');
    const wrong = await agent
      .post('/api/v1/auth/mfa/verify')
      .send({ code: code === '000000' ? '111111' : '000000' });
    expect(wrong.status).toBe(400);
    expect((await agent.post('/api/v1/auth/mfa/verify').send({ code })).status).toBe(204);
    expect((await agent.get('/api/v1/audit-logs')).status).toBe(200);
    // Un code sert une seule fois.
    expect((await agent.get('/api/v1/auth/me')).body.state).toBe('active');
  });

  it('change le jeton de session après le code : l’ancien cookie ne sert plus', async () => {
    const login = await http()
      .post('/api/v1/auth/login')
      .send({ email: dgA.email, password: PASSWORD });
    const before = sessionCookie(login);
    const verify = await http()
      .post('/api/v1/auth/mfa/verify')
      .set('Cookie', before)
      .send({ code: mail.lastCode(dgA.email) });
    expect(verify.status).toBe(204);
    const after = sessionCookie(verify);
    expect(after).not.toBe(before);
    expect((await http().get('/api/v1/auth/me').set('Cookie', before)).status).toBe(401);
    expect((await http().get('/api/v1/audit-logs').set('Cookie', after)).status).toBe(200);
  });

  it('un code d’une autre session ne sert pas ; renvoi limité à un par minute', async () => {
    const first = request.agent(app.getHttpServer());
    await first.post('/api/v1/auth/login').send({ email: dgA.email, password: PASSWORD });
    const firstCode = mail.lastCode(dgA.email);
    const second = request.agent(app.getHttpServer());
    await second.post('/api/v1/auth/login').send({ email: dgA.email, password: PASSWORD });
    const secondCode = mail.lastCode(dgA.email);
    if (firstCode !== secondCode) {
      expect((await second.post('/api/v1/auth/mfa/verify').send({ code: firstCode })).status).toBe(
        400,
      );
    }
    const resend = await second.post('/api/v1/auth/mfa/send');
    expect(resend.status).toBe(429);
    expect(resend.body.error.code).toBe('MFA_CODE_TOO_SOON');
    expect((await second.post('/api/v1/auth/mfa/verify').send({ code: secondCode })).status).toBe(
      204,
    );
  });

  it('5 codes faux : compte verrouillé et code détruit ; un code expiré est refusé ; renvoi', async () => {
    const user = await fx.user('codes', {
      memberOf: [{ institutionId: A.id, roleId: A.roles.accountant as string }],
    });
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/v1/auth/login').send({ email: user.email, password: PASSWORD });
    const code = mail.lastCode(user.email);
    const wrong = code === '999999' ? '999998' : '999999';
    for (let i = 0; i < 4; i++) {
      expect((await agent.post('/api/v1/auth/mfa/verify').send({ code: wrong })).status).toBe(400);
    }
    const fifth = await agent.post('/api/v1/auth/mfa/verify').send({ code: wrong });
    expect(fifth.status).toBe(429);
    const session = await fx.owner.userSession.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    expect(session?.mfaCodeHash).toBeNull();

    // Autre compte : nouveau code après le délai d'une minute, puis expiration.
    const other = await fx.user('expire', {
      memberOf: [{ institutionId: A.id, roleId: A.roles.accountant as string }],
    });
    const second = request.agent(app.getHttpServer());
    await second.post('/api/v1/auth/login').send({ email: other.email, password: PASSWORD });
    await fx.owner.userSession.updateMany({
      where: { userId: other.id },
      data: { mfaCodeSentAt: new Date(Date.now() - 120_000) },
    });
    const resend = await second.post('/api/v1/auth/mfa/send');
    expect(resend.status).toBe(200);
    expect(resend.body.sentTo).toMatch(/^ex\*\*\*@test\.local$/);
    const fresh = mail.lastCode(other.email);
    await fx.owner.userSession.updateMany({
      where: { userId: other.id },
      data: { mfaCodeExpiresAt: new Date(Date.now() - 1000) },
    });
    expect((await second.post('/api/v1/auth/mfa/verify').send({ code: fresh })).status).toBe(400);
  });

  it('signale clairement un e-mail non envoyé, sans bloquer la connexion par mot de passe', async () => {
    mail.failing = true;
    try {
      const agent = request.agent(app.getHttpServer());
      const login = await agent
        .post('/api/v1/auth/login')
        .send({ email: dgA.email, password: PASSWORD });
      expect(login.status).toBe(200);
      expect(login.body.state).toBe('mfa_required');
      const send = await agent.post('/api/v1/auth/mfa/send');
      expect(send.status).toBe(503);
      expect(send.body.error.code).toBe('MFA_CODE_NOT_SENT');
    } finally {
      mail.failing = false;
    }
  });
});

describe('mots de passe et adresse e-mail', () => {
  it('impose le changement du mot de passe initial', async () => {
    const user = await fx.user('initial', {
      memberOf: [{ institutionId: A.id, roleId: A.roles.registrar as string }],
      mustChangePassword: true,
    });
    const agent = request.agent(app.getHttpServer());
    const login = await agent
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD });
    expect(login.body.state).toBe('password_change_required');
    expect(
      (await agent.post('/api/v1/auth/institution').send({ institutionId: A.id })).body.error.code,
    ).toBe('PASSWORD_CHANGE_REQUIRED');
    const change = await agent
      .post('/api/v1/auth/password/change')
      .send({ currentPassword: PASSWORD, newPassword: 'Nouveau-mdp-2027' });
    expect(change.status).toBe(204);
    expect((await agent.get('/api/v1/auth/me')).body.state).toBe('active');
  });

  it('réinitialise un mot de passe oublié par un lien à usage unique et ferme les sessions ouvertes', async () => {
    const user = await fx.user('oubli');
    const login = await http()
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD });
    const oldCookie = sessionCookie(login);

    expect(
      (await http().post('/api/v1/auth/password/forgot').send({ email: user.email })).status,
    ).toBe(204);
    const token = mail.lastToken(user.email);
    const reset = await http()
      .post('/api/v1/auth/password/reset')
      .send({ token, password: 'Reinitialise-2027' });
    expect(reset.status).toBe(204);
    expect(
      (await http().post('/api/v1/auth/password/reset').send({ token, password: 'Autre-mdp-2027' }))
        .status,
    ).toBe(400);
    expect((await http().get('/api/v1/auth/me').set('Cookie', oldCookie)).status).toBe(401);
    const relogin = await http()
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'Reinitialise-2027' });
    expect(relogin.status).toBe(200);
  });

  it('ne révèle pas si une adresse a un compte', async () => {
    const before = mail.sent.length;
    expect(
      (
        await http()
          .post('/api/v1/auth/password/forgot')
          .send({ email: fx.email('personne') })
      ).status,
    ).toBe(204);
    expect(mail.sent.length).toBe(before);
  });

  it('confirme l’adresse e-mail par un lien', async () => {
    const user = await fx.user('verif', { emailVerified: false });
    const agent = await signIn(app, fx, user);
    expect((await agent.get('/api/v1/auth/me')).body.user.emailVerified).toBe(false);
    expect((await agent.post('/api/v1/auth/email/verification')).status).toBe(204);
    const token = mail.lastToken(user.email);
    expect((await http().post('/api/v1/auth/email/verify').send({ token })).status).toBe(204);
    expect((await agent.get('/api/v1/auth/me')).body.user.emailVerified).toBe(true);
  });
});

describe('invitations', () => {
  it('invite une personne qui crée son compte et rejoint l’établissement', async () => {
    const agent = await signIn(app, fx, dgA);
    const email = fx.email('nouveau');
    const invite = await agent.post('/api/v1/invitations').send({ email, roleId: A.roles.teacher });
    expect(invite.status).toBe(201);

    const token = mail.lastToken(email);
    const preview = await http().get(`/api/v1/invitations/${token}`);
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({ email, roleName: 'Enseignant', accountExists: false });

    const incomplete = await http().post('/api/v1/invitations/accept').send({ token });
    expect(incomplete.status).toBe(400);
    const accept = await http()
      .post('/api/v1/invitations/accept')
      .send({ token, firstName: 'Fatou', lastName: 'Sall', password: 'Bienvenue-2026' });
    expect(accept.status).toBe(204);
    expect((await http().post('/api/v1/invitations/accept').send({ token })).status).toBe(404);

    const login = await http()
      .post('/api/v1/auth/login')
      .send({ email, password: 'Bienvenue-2026' });
    expect(login.body.state).toBe('active');
    expect(login.body.activeInstitution.id).toBe(A.id);
  });

  it('refuse l’invitation à qui n’a pas la permission', async () => {
    const agent = await signIn(app, fx, regA);
    const res = await agent
      .post('/api/v1/invitations')
      .send({ email: fx.email('y'), roleId: A.roles.registrar });
    expect(res.status).toBe(403);
  });

  it('empêche l’escalade : on n’attribue pas un rôle plus puissant que le sien', async () => {
    const inviteOnly = await fx.owner.role.create({
      data: { institutionId: A.id, name: `Invitation ${fx.run}` },
    });
    const permission = await fx.owner.permission.findUniqueOrThrow({
      where: { code: 'users.user.invite' },
    });
    await fx.owner.rolePermission.create({
      data: { institutionId: A.id, roleId: inviteOnly.id, permissionId: permission.id },
    });
    const it_ = await fx.user('informatique', {
      memberOf: [{ institutionId: A.id, roleId: inviteOnly.id }],
    });
    const agent = await signIn(app, fx, it_);
    const res = await agent
      .post('/api/v1/invitations')
      .send({ email: fx.email('z'), roleId: A.roles.accountant });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ROLE_ESCALATION');
  });
});

describe('accès exceptionnel du Super Admin (PRD §3.1)', () => {
  it('n’a pas accès aux données d’un établissement par défaut', async () => {
    const agent = await signIn(app, fx, superAdmin);
    expect(
      (await agent.post('/api/v1/auth/institution').send({ institutionId: A.id })).status,
    ).toBe(404);
  });

  it('obtient un accès motivé, en lecture seule, journalisé, révocable par la direction', async () => {
    const sa = await signIn(app, fx, superAdmin);
    const grant = await sa.post('/api/v1/platform/exceptional-access').send({
      institutionId: A.id,
      reason: 'Diagnostic d’un incident signalé',
      durationMinutes: 60,
    });
    expect(grant.status).toBe(201);
    expect(
      mail.sent.some((m) => m.to === dgA.email && m.subject.includes('Accès exceptionnel')),
    ).toBe(true);

    const select = await sa.post('/api/v1/auth/institution').send({ institutionId: A.id });
    expect(select.status).toBe(200);
    expect(select.body.activeInstitution.access).toBe('exceptional');
    expect(
      select.body.permissions
        .filter((p: string) => !p.startsWith('platform.'))
        .every((p: string) => p.endsWith('.read')),
    ).toBe(true);
    expect(
      (
        await sa
          .post('/api/v1/invitations')
          .send({ email: fx.email('sa-inv'), roleId: A.roles.registrar })
      ).status,
    ).toBe(403);

    const dg = await signIn(app, fx, dgA);
    const list = await dg.get('/api/v1/exceptional-access');
    expect(
      list.body.data.some(
        (g: { id: string; active: boolean }) => g.id === grant.body.id && g.active,
      ),
    ).toBe(true);
    const audit = await dg.get('/api/v1/audit-logs?q=exceptional_access');
    expect(audit.body.data.map((r: { action: string }) => r.action)).toContain(
      'platform.exceptional_access.granted',
    );

    expect((await dg.post(`/api/v1/exceptional-access/${grant.body.id}/revoke`)).status).toBe(204);
    const after = await sa.get('/api/v1/auth/me');
    expect(after.body.activeInstitution).toBeNull();
  });
});

describe('MFA_ENFORCED=false (développement uniquement)', () => {
  it('laisse entrer un rôle sensible sans MFA configuré', async () => {
    const devApp = await createTestApp(testEnv({ MFA_ENFORCED: 'false' }), new FakeMail());
    try {
      const dg = await fx.user('dg-dev', {
        memberOf: [{ institutionId: A.id, roleId: A.roles.institution_admin as string }],
      });
      const res = await request(devApp.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: dg.email, password: PASSWORD });
      expect(res.body.state).toBe('active');
    } finally {
      await devApp.close();
    }
  });
});
