import { Injectable } from '@nestjs/common';
import { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';
import { currentInstitutionId } from '../../core/common';

/** Étudiant admis à la délibération annuelle publiée du dernier niveau de sa formation. */
export interface GraduationCandidate {
  studentId: string;
  programId: string;
  programName: string;
  deliberationId: string;
  /** Année civile de fin de l'année académique (ex. 2027 pour 2026-2027). */
  graduationYear: number;
  mention: string | null;
  publishedAt: Date;
}

/**
 * Contrat public du module 13 pour les anciens étudiants (module 23c) : qui a obtenu son diplôme. Seules comptent
 * les délibérations **annuelles publiées** d'une classe du **dernier niveau** (rang le plus élevé) de la formation ;
 * pour chaque étudiant, la session de rattrapage remplace la session normale ; la décision retenue est « admis ».
 */
@Injectable()
export class DeliberationGraduatesService {
  constructor(private readonly prisma: PrismaService) {}

  async candidates(): Promise<GraduationCandidate[]> {
    const institutionId = currentInstitutionId();
    const rows = await this.prisma.tx((tx) =>
      tx.$queryRaw<
        Array<{
          student_id: string;
          program_id: string;
          program_name: string;
          deliberation_id: string;
          year: number;
          mention: string | null;
          published_at: Date;
          decision: string;
        }>
      >(Prisma.sql`
        WITH last_level AS (
          SELECT program_id, max(rank) AS rank
            FROM levels
           WHERE institution_id = ${institutionId}::uuid AND deleted_at IS NULL
           GROUP BY program_id
        ), res AS (
          SELECT DISTINCT ON (c.program_id, r.student_id)
                 r.student_id, c.program_id, p.name AS program_name, d.id AS deliberation_id,
                 extract(year FROM y.end_date)::int AS year,
                 COALESCE(r.mention, r.proposed_mention) AS mention, d.published_at,
                 r.decision::text AS decision
            FROM deliberations d
            JOIN classes c ON c.id = d.class_id
            JOIN levels l ON l.id = c.level_id
            JOIN last_level ll ON ll.program_id = c.program_id AND ll.rank = l.rank
            JOIN programs p ON p.id = c.program_id
            JOIN academic_years y ON y.id = d.academic_year_id
            JOIN deliberation_results r ON r.deliberation_id = d.id
           WHERE d.institution_id = ${institutionId}::uuid
             AND d.deleted_at IS NULL
             AND d.kind = 'year'
             AND d.status = 'published'
           ORDER BY c.program_id, r.student_id, y.end_date DESC, (d.session = 'retake') DESC
        )
        SELECT * FROM res WHERE decision = 'admitted'`),
    );
    return rows.map((r) => ({
      studentId: r.student_id,
      programId: r.program_id,
      programName: r.program_name,
      deliberationId: r.deliberation_id,
      graduationYear: Number(r.year),
      mention: r.mention,
      publishedAt: r.published_at,
    }));
  }
}
