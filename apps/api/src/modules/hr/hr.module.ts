import { Module } from '@nestjs/common';
import { InstitutionModule } from '../institution/institution.module';
import { EmployeesService } from './employees.service';
import { HrEmployeesController, HrLeavesController, HrPayrollController } from './hr.controller';
import { HrRepository } from './hr.repository';
import { LeavesService } from './leaves.service';
import { PayrollService } from './payroll.service';

/**
 * Module 23a, ressources humaines : personnel (fiches, postes, contrats, absences, dossier), congés en jours
 * ouvrés avec soldes et décision, éléments de rémunération du mois et export. Émet hr.leave_decided (module 16).
 */
@Module({
  imports: [InstitutionModule],
  controllers: [HrEmployeesController, HrLeavesController, HrPayrollController],
  providers: [HrRepository, EmployeesService, LeavesService, PayrollService],
  exports: [EmployeesService],
})
export class HrModule {}
