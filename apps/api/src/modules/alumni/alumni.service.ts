import { HttpStatus, Injectable } from '@nestjs/common';
import type { AlumniProfile, Prisma } from '@educore/database';
import type {
  AlumniDirectoryEntryDto,
  AlumniDirectoryQuery,
  AlumniOverviewDto,
  AlumniProfileDto,
  AlumniProfileInput,
  AlumniStatsDto,
  MyAlumniDto,
  PaginatedResult,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { currentInstitutionId, currentUserId, paginated, skipTake } from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { AlumniAudit, AlumniPermissions as P } from './alumni.permissions';
import { AlumniRepository } from './alumni.repository';
import { insertionStats } from './alumni.rules';
import { GraduatesService } from './graduates.service';

const forbidden = (code: string, message: string) =>
  new ApiException(HttpStatus.FORBIDDEN, code, message);

const EMPTY_PROFILE: AlumniProfileDto = {
  consentedAt: null,
  situation: null,
  employer: null,
  jobTitle: null,
  sector: null,
  city: null,
  country: null,
  linkedinUrl: null,
  bio: null,
  directoryOptIn: false,
  offersOptIn: false,
  updatedAt: null,
};

function profileDto(row: AlumniProfile | null): AlumniProfileDto {
  if (!row) return EMPTY_PROFILE;
  return {
    consentedAt: row.consentedAt?.toISOString() ?? null,
    situation: row.situation,
    employer: row.employer,
    jobTitle: row.jobTitle,
    sector: row.sector,
    city: row.city,
    country: row.country,
    linkedinUrl: row.linkedinUrl,
    bio: row.bio,
    directoryOptIn: row.directoryOptIn,
    offersOptIn: row.offersOptIn,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Espace anciens (module 23c) : profil professionnel **déclaratif et volontaire** (loi 2008-12 : consentement
 * daté, retrait qui efface), annuaire réservé à ceux qui y figurent eux-mêmes, statistiques agrégées.
 */
@Injectable()
export class AlumniService {
  constructor(
    private readonly repository: AlumniRepository,
    private readonly graduates: GraduatesService,
    private readonly audit: AuditService,
  ) {}

  /** Compte connecté qui a au moins un diplôme enregistré (policy de `alumni.profile.update_self`). */
  private async ownRecords() {
    const userId = currentUserId();
    const records = userId ? await this.repository.recordsOfUser(userId) : [];
    if (!userId || records.length === 0) {
      throw forbidden(
        'NOT_ALUMNI',
        'L’espace anciens est ouvert aux diplômés de l’établissement, une fois leur diplôme enregistré.',
      );
    }
    return { userId, records };
  }

  async me(): Promise<MyAlumniDto> {
    const { userId, records } = await this.ownRecords();
    return {
      records: records.map((r) => ({
        id: r.id,
        programName: r.programName,
        graduationYear: r.graduationYear,
        mention: r.mention,
      })),
      profile: profileDto(await this.repository.profile(userId)),
    };
  }

  async saveProfile(input: AlumniProfileInput): Promise<MyAlumniDto> {
    const { userId } = await this.ownRecords();
    const before = await this.repository.profile(userId);
    await this.repository.tx(async (tx) => {
      await this.repository.upsertProfile(tx, currentInstitutionId(), userId, {
        consentedAt: before?.consentedAt ?? new Date(),
        situation: input.situation,
        employer: input.employer ?? null,
        jobTitle: input.jobTitle ?? null,
        sector: input.sector ?? null,
        city: input.city ?? null,
        country: input.country ?? null,
        linkedinUrl: input.linkedinUrl ?? null,
        bio: input.bio ?? null,
        directoryOptIn: input.directoryOptIn,
        offersOptIn: input.offersOptIn,
      });
      await this.audit.log(
        {
          action: AlumniAudit.profileSaved,
          entity: 'alumni_profile',
          entityId: before?.id ?? null,
          // Pas les données professionnelles dans le journal : seulement les choix.
          after: {
            consent: true,
            directoryOptIn: input.directoryOptIn,
            offersOptIn: input.offersOptIn,
          },
        },
        tx,
      );
    });
    return this.me();
  }

  /** Retrait du consentement : toutes les données professionnelles sont effacées, l'annuaire et les offres aussi. */
  async withdrawConsent(): Promise<MyAlumniDto> {
    const { userId } = await this.ownRecords();
    const before = await this.repository.profile(userId);
    if (before?.consentedAt) {
      await this.repository.tx(async (tx) => {
        await this.repository.upsertProfile(tx, currentInstitutionId(), userId, {
          consentedAt: null,
          situation: null,
          employer: null,
          jobTitle: null,
          sector: null,
          city: null,
          country: null,
          linkedinUrl: null,
          bio: null,
          directoryOptIn: false,
          offersOptIn: false,
        });
        await this.audit.log(
          {
            action: AlumniAudit.consentWithdrawn,
            entity: 'alumni_profile',
            entityId: before.id,
          },
          tx,
        );
      });
    }
    return this.me();
  }

  /** Programmes des diplômes du compte connecté (offres visées). */
  async ownProgramIds(): Promise<string[]> {
    const { records } = await this.ownRecords();
    return records.flatMap((r) => (r.programId ? [r.programId] : []));
  }

  // ─── Annuaire ───

  /**
   * Annuaire : seuls les anciens qui ont consenti et choisi d'y figurer apparaissent. La direction (droits de
   * gestion ou de statistiques) le consulte librement ; un ancien doit y figurer lui-même pour voir les autres.
   */
  async directory(query: AlumniDirectoryQuery): Promise<PaginatedResult<AlumniDirectoryEntryDto>> {
    const permissions = currentContext().permissions;
    const staff = !!permissions?.has(P.stats) || !!permissions?.has(P.graduates);
    if (!staff) {
      const { userId } = await this.ownRecords();
      const own = await this.repository.profile(userId);
      if (!own?.consentedAt || !own.directoryOptIn) {
        throw forbidden(
          'DIRECTORY_OPT_IN_REQUIRED',
          'Pour consulter l’annuaire, acceptez d’abord d’y figurer dans votre profil.',
        );
      }
    }
    const records: Prisma.AlumniRecordListRelationFilter | undefined =
      query.programId || query.year
        ? {
            some: {
              deletedAt: null,
              ...(query.programId ? { programId: query.programId } : {}),
              ...(query.year ? { graduationYear: query.year } : {}),
            },
          }
        : undefined;
    const where: Prisma.AlumniProfileWhereInput = {
      ...(query.situation ? { situation: query.situation } : {}),
      user: { alumniRecords: records ?? { some: { deletedAt: null } } },
      ...(query.q
        ? {
            OR: [
              { user: { lastName: { contains: query.q, mode: 'insensitive' } } },
              { user: { firstName: { contains: query.q, mode: 'insensitive' } } },
              { employer: { contains: query.q, mode: 'insensitive' } },
              { jobTitle: { contains: query.q, mode: 'insensitive' } },
              { sector: { contains: query.q, mode: 'insensitive' } },
              { city: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.directory(where, skip, take);
    return paginated(
      rows.map((p) => ({
        id: p.id,
        firstName: p.user.firstName,
        lastName: p.user.lastName,
        diplomas: p.user.alumniRecords,
        situation: p.situation,
        employer: p.employer,
        jobTitle: p.jobTitle,
        sector: p.sector,
        city: p.city,
        country: p.country,
        linkedinUrl: p.linkedinUrl,
        bio: p.bio,
      })),
      total,
      query,
    );
  }

  // ─── Pilotage ───

  async stats(): Promise<AlumniStatsDto> {
    const rows = await this.repository.statsRows();
    const userIds = [...new Set(rows.flatMap((r) => (r.userId ? [r.userId] : [])))];
    const situations = new Map(
      (userIds.length ? await this.repository.consentedProfiles(userIds) : []).map((p) => [
        p.userId,
        p.situation,
      ]),
    );
    return insertionStats(
      rows.map((r) => ({
        programId: r.programId,
        programName: r.programName,
        graduationYear: r.graduationYear,
        situation: (r.userId && situations.get(r.userId)) || null,
      })),
    );
  }

  async overview(): Promise<AlumniOverviewDto> {
    const canGraduate = !!currentContext().permissions?.has(P.graduates);
    const [graduates, [respondents, inDirectory], publishedOffers, programs, years, pending] =
      await Promise.all([
        this.repository.countRecords(),
        this.repository.countProfiles(),
        this.repository.countPublishedOffers(),
        this.repository.programs(),
        this.repository.recordYears(),
        canGraduate ? this.graduates.candidates() : Promise.resolve([]),
      ]);
    return {
      graduates,
      pending: pending.filter((c) => !c.blocked).length,
      respondents,
      inDirectory,
      publishedOffers,
      programs: programs.map((p) => ({ id: p.id, name: p.name })),
      years: years.map((y) => y.graduationYear),
    };
  }
}
