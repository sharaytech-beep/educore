import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { currentUserId } from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { StructureService } from '../academics/structure.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { StudentsPermissions as P } from './students.permissions';
import { StudentsRepository, type GuardianTopic } from './students.repository';

/**
 * Portée de lecture des dossiers (policy du module 07, PERMISSIONS.md « policy ») :
 *  - droit complet à l'échelle de l'établissement : tous les dossiers ;
 *  - rôle limité à un campus, un département ou une classe : les étudiants inscrits dans ce périmètre ;
 *  - étudiant : son propre dossier ; parent ou tuteur : les étudiants qui lui sont liés ;
 *  - enseignant : les classes de ses affectations en cours (module 09, PRD §8 règle 11) et celles de sa portée.
 * Un dossier hors de la portée répond 404, comme un dossier d'un autre établissement.
 */
@Injectable()
export class StudentsScope {
  constructor(
    private readonly repository: StudentsRepository,
    private readonly structure: StructureService,
    private readonly teachers: TeachersAccess,
  ) {}

  /**
   * Filtre Prisma à ajouter aux lectures ; `null` = aucun filtre (tous les dossiers). Avec `topic`, un tuteur ne voit
   * que les enfants dont le lien autorise ce sujet (résultats, présences, finances).
   */
  async where(topic?: GuardianTopic): Promise<Prisma.StudentWhereInput | null> {
    const ctx = currentContext();
    if (ctx.access === 'exceptional') return null;
    const userId = currentUserId();
    if (!userId) return { id: { in: [] } };
    const grants = await this.repository.grants(userId, P.read);
    const campusIds: string[] = [];
    const classIds: string[] = [];
    const programIds: string[] = [];
    const studentIds: string[] = [];
    for (const g of grants) {
      const grant = g.role.permissions[0]?.grant ?? 'full';
      if (grant === 'full') {
        if (g.scopeType === 'institution') return null;
        if (g.scopeType === 'campus' && g.scopeId) campusIds.push(g.scopeId);
        if (g.scopeType === 'class' && g.scopeId) classIds.push(g.scopeId);
        if (g.scopeType === 'department' && g.scopeId) {
          const programs = await this.structure.listPrograms({
            departmentId: g.scopeId,
            page: 1,
            pageSize: 100,
            includeArchived: true,
          });
          programIds.push(...programs.data.map((p) => p.id));
        }
        continue;
      }
      // Droit « policy » : selon la nature du rôle.
      if (g.role.code === 'student') {
        const own = await this.repository.findByUser(userId);
        if (own) studentIds.push(own.id);
      } else if (g.role.code === 'guardian') {
        studentIds.push(...(await this.repository.guardianStudentIds(userId, topic)));
      } else if (g.role.code === 'teacher' && g.scopeType === 'institution') {
        classIds.push(...(await this.teachers.assignedClassIds(userId)));
      } else if (g.scopeType === 'class' && g.scopeId) {
        classIds.push(g.scopeId);
      } else if (g.scopeType === 'campus' && g.scopeId) {
        campusIds.push(g.scopeId);
      }
    }
    const or: Prisma.StudentWhereInput[] = [];
    if (studentIds.length) or.push({ id: { in: studentIds } });
    if (classIds.length)
      or.push({ enrollments: { some: { status: 'active', classId: { in: classIds } } } });
    if (campusIds.length)
      or.push({ enrollments: { some: { status: 'active', campusId: { in: campusIds } } } });
    if (programIds.length)
      or.push({ enrollments: { some: { status: 'active', programId: { in: programIds } } } });
    return or.length > 0 ? { OR: or } : { id: { in: [] } };
  }
}
