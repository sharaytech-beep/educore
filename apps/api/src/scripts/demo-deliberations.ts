/* eslint-disable no-console -- commande d'administration : elle affiche son résultat. */
/**
 * Délibérations de DÉMONSTRATION (D-86) calculées à partir des vraies notes : pour chaque classe de
 * « IUP-Santé — Démo » qui a des évaluations validées au semestre 1 et pas encore de délibération, le workflow réel
 * du module 16 est déroulé (création, clôture de la saisie, calcul, jury, décisions, validation, publication), au
 * nom d'un Directeur général de la démo. Rien n'est écrit en dehors de l'établissement de démonstration.
 *
 *   node dist/scripts/demo-deliberations.js        (dans le conteneur api, après seed-demo-institution.js)
 */
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { config as loadDotenv } from 'dotenv';
import { AppModule } from '../app.module';
import { PermissionService } from '../core/auth/permission.service';
import { loadEnv } from '../core/config/env';
import { runWithContext, type RequestContext } from '../core/context/request-context';
import { PrismaService } from '../core/database/prisma.service';
import { DeliberationsService } from '../modules/deliberations/deliberations.service';

const DEMO_SLUG = 'iup-sante-demo';

async function main(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const rootEnv = resolve(__dirname, '../../../../.env');
    if (existsSync(rootEnv)) loadDotenv({ path: rootEnv, quiet: true });
  }
  // Pas de distribution ici : les événements (résultats publiés…) restent dans la file et l'API en service les
  // distribue, ce qui évite de couper un envoi en cours à la fermeture du script.
  const env = loadEnv({ ...process.env, EVENTS_POLL_MS: '0', NOTIFICATIONS_POLL_MS: '0' });
  const app = await NestFactory.createApplicationContext(AppModule.register(env), {
    logger: ['error', 'warn'],
  });
  try {
    const prisma = app.get(PrismaService);
    const institution = await prisma.db.institution.findUnique({ where: { slug: DEMO_SLUG } });
    if (!institution) throw new Error('Établissement de démonstration introuvable.');
    const base: RequestContext = { institutionId: institution.id, access: 'member' };

    await runWithContext(base, async () => {
      const director = await prisma.db.userRole.findFirst({
        where: { role: { code: 'institution_admin', deletedAt: null }, user: { deletedAt: null } },
        include: { user: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!director) throw new Error('Aucun Directeur général dans la démo.');
      const permissions = await app.get(PermissionService).resolve(base, director.user);
      const ctx: RequestContext = { ...base, userId: director.userId, permissions };

      await runWithContext(ctx, async () => {
        const service = app.get(DeliberationsService);
        const classes = await prisma.db.academicClass.findMany({
          where: {
            deletedAt: null,
            academicYear: { isCurrent: true },
            id: {
              in: (
                await prisma.db.assessment.findMany({
                  where: { status: 'validated', deletedAt: null },
                  select: { classId: true },
                  distinct: ['classId'],
                })
              ).map((a) => a.classId),
            },
          },
          orderBy: { code: 'asc' },
        });
        const rule = await prisma.db.gradingRule.findFirst({
          where: { scope: 'institution', supersededAt: null },
          orderBy: { version: 'desc' },
        });
        /** Jury, décisions des étudiants « en attente », validation et publication. */
        const finish = async (id: string) => {
          await service.setJury(id, {
            meetingAt: '2026-12-04T09:00:00+00:00',
            location: 'Salle des délibérations',
            members: [
              { name: 'Directeur des études', role: 'president' },
              { name: 'Responsable pédagogique de la formation', role: 'member' },
              { name: 'Secrétariat pédagogique', role: 'secretary' },
            ],
          });
          await service.advance(id); // préparée
          await service.advance(id); // réunion du jury
          const pending = await prisma.db.deliberationResult.findMany({
            where: { deliberationId: id, decision: 'pending' },
          });
          for (const r of pending) {
            await service.decide(r.id, {
              decision: 'adjourned',
              reason: 'Résultats incomplets : ajourné par le jury.',
            });
          }
          await service.advance(id); // décisions arrêtées
          await service.validate(id);
          return service.publish(id);
        };
        let done = 0;
        for (const klass of classes) {
          const exists = await prisma.db.deliberation.findFirst({
            where: { classId: klass.id, kind: 'period', periodIndex: 1, deletedAt: null },
          });
          let d;
          if (!exists) {
            d = await service.create({
              classId: klass.id,
              kind: 'period',
              periodIndex: 1,
              session: 'normal',
            });
            while (d.status !== 'computed') d = await service.advance(d.id);
          } else if (
            exists.stats !== null &&
            rule &&
            exists.ruleVersion !== rule.version &&
            ['validated', 'published'].includes(exists.status)
          ) {
            // Règle changée (format IUP-Santé) : réouverture tracée, puis nouveau calcul sur les nouvelles notes.
            await service.reopen(
              exists.id,
              'Démonstration : recalcul selon le règlement IUP-Santé (examen d’UE).',
            );
            await service.back(exists.id); // préparée
            await service.back(exists.id); // moyennes calculées
            await service.recompute(exists.id);
            d = exists;
          } else continue;
          d = await finish(d.id);
          const results = await prisma.db.deliberationResult.findMany({
            where: { deliberationId: d.id },
            select: { decision: true },
          });
          const admitted = results.filter((r) => r.decision === 'admitted').length;
          console.log(`${klass.name} : ${admitted}/${results.length} admis — ${d.title}.`);
          done++;
        }
        console.log(
          done > 0
            ? `${done} délibération(s) calculée(s), validée(s) et publiée(s).`
            : 'Rien à faire : chaque classe a déjà sa délibération du semestre 1, calculée avec la règle en vigueur.',
        );
      });
    });
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
