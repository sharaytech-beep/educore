import { Injectable } from '@nestjs/common';
import { currentUserId } from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { TeachersRepository } from './teachers.repository';

/**
 * Policy d'accès des enseignants (PRD §8 règle 11, PERMISSIONS.md « policy ») : contrat public réutilisé par les
 * présences (11), les notes (12) et le portail enseignant (17).
 *
 *  - `teacherCanAccess(classId, subjectId?)` : l'utilisateur courant est l'enseignant d'une affectation en cours de
 *    cette classe (et de cette matière si elle est donnée) ;
 *  - `assignedClassIds()` : classes de ses affectations en cours ;
 *  - `restriction(permission)` : `null` si l'utilisateur a le droit complet, sinon l'identifiant de son profil
 *    enseignant (droit « policy » : ses propres données uniquement), ou `'none'` s'il n'a pas de profil.
 */
@Injectable()
export class TeachersAccess {
  constructor(private readonly repository: TeachersRepository) {}

  /** Profil enseignant de l'utilisateur courant (ou de `userId`), `null` sans profil actif. */
  async ownTeacherId(userId = currentUserId()): Promise<string | null> {
    if (!userId) return null;
    const row = await this.repository.findByUser(userId);
    return row && !row.archivedAt ? row.id : null;
  }

  async teacherCanAccess(
    classId: string,
    subjectId?: string | null,
    userId = currentUserId(),
  ): Promise<boolean> {
    const teacherId = await this.ownTeacherId(userId);
    if (!teacherId) return false;
    const found = await this.repository.findActiveAssignment({
      teacherId,
      classId,
      ...(subjectId ? { subjectId } : {}),
    });
    return found !== null;
  }

  /** Vrai si l'utilisateur courant est le responsable de cette UE dans cette classe (D-52). */
  async isUnitResponsible(
    classId: string,
    teachingUnitId: string,
    userId = currentUserId(),
  ): Promise<boolean> {
    const teacherId = await this.ownTeacherId(userId);
    if (!teacherId) return false;
    const row = await this.repository.findUnitResponsible(classId, teachingUnitId);
    return row?.teacherId === teacherId;
  }

  /** UE dont l'utilisateur courant est responsable. */
  async ownUnits(userId = currentUserId()): Promise<{ classId: string; teachingUnitId: string }[]> {
    const teacherId = await this.ownTeacherId(userId);
    return teacherId ? this.repository.unitsOf(teacherId) : [];
  }

  async assignedClassIds(userId = currentUserId()): Promise<string[]> {
    const teacherId = await this.ownTeacherId(userId);
    return teacherId ? this.repository.assignedClassIds(teacherId) : [];
  }

  /** Vrai si l'utilisateur détient `permission` en droit complet (dans au moins un de ses rôles). */
  async hasFull(permission: string): Promise<boolean> {
    const ctx = currentContext();
    if (ctx.access === 'exceptional') return true;
    const userId = currentUserId();
    if (!userId) return false;
    const grants = await this.repository.grants(userId, permission);
    return grants.some((g) => (g.role.permissions[0]?.grant ?? 'full') === 'full');
  }

  async restriction(permission: string): Promise<string | null> {
    if (await this.hasFull(permission)) return null;
    return (await this.ownTeacherId()) ?? 'none';
  }
}
