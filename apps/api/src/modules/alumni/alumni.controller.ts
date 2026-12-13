import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ALUMNI_SITUATION_LABELS,
  ALUMNI_SITUATIONS,
  ALUMNI_SOURCE_LABELS,
  alumniDirectoryQuerySchema,
  alumniOfferListQuerySchema,
  alumniOfferSchema,
  alumniProfileSchema,
  alumniRecordListQuerySchema,
  alumniRecordUpdateSchema,
  graduateConfirmSchema,
  uuidSchema,
  type AlumniDirectoryQuery,
  type AlumniOfferInput,
  type AlumniOfferListQuery,
  type AlumniProfileInput,
  type AlumniRecordListQuery,
  type AlumniRecordUpdateInput,
  type AlumniStatsRowDto,
  type GraduateConfirmInput,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import { MAX_EXPORT_ROWS, sendXlsx } from '../../core/export/xlsx';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { AlumniPermissions as P } from './alumni.permissions';
import { AlumniService } from './alumni.service';
import { GraduatesService } from './graduates.service';
import { OffersService } from './offers.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const upload = FileInterceptor('file', {
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
});

/** Pilotage des anciens (module 23c) : diplômés, import, statistiques, annuaire, offres. */
@Controller('alumni')
export class AlumniController {
  constructor(
    private readonly alumni: AlumniService,
    private readonly graduates: GraduatesService,
    private readonly offers: OffersService,
  ) {}

  @RequirePermission(P.offers)
  @Get('overview')
  overview() {
    return this.alumni.overview();
  }

  // ─── Diplômés ───

  @RequirePermission(P.graduates)
  @Get('candidates')
  candidates() {
    return this.graduates.candidates();
  }

  @RequirePermission(P.graduates)
  @Post('candidates/confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@Body(new ZodValidationPipe(graduateConfirmSchema)) body: GraduateConfirmInput) {
    return this.graduates.confirm(body);
  }

  @RequirePermission(P.graduates)
  @Get('records')
  records(@Query(new ZodValidationPipe(alumniRecordListQuerySchema)) query: AlumniRecordListQuery) {
    return this.graduates.list(query);
  }

  @RequirePermission(P.graduates)
  @Get('records/export')
  async exportRecords(
    @Query(new ZodValidationPipe(alumniRecordListQuerySchema)) query: AlumniRecordListQuery,
    @Res() res: Response,
  ): Promise<void> {
    const rows = await this.graduates.exportRows(query, MAX_EXPORT_ROWS);
    await sendXlsx(
      res,
      'anciens-etudiants',
      'Diplômés',
      [
        { header: 'Nom', width: 22, value: (r) => r.lastName },
        { header: 'Prénom(s)', width: 22, value: (r) => r.firstName },
        { header: 'Matricule', width: 16, value: (r) => r.matricule },
        { header: 'Formation', width: 36, value: (r) => r.programName },
        { header: 'Année du diplôme', width: 14, value: (r) => r.graduationYear },
        { header: 'Mention', width: 14, value: (r) => r.mention },
        { header: 'E-mail', width: 28, value: (r) => r.email },
        { header: 'Téléphone', width: 18, value: (r) => r.phone },
        { header: 'Origine', width: 14, value: (r) => ALUMNI_SOURCE_LABELS[r.source] },
        { header: 'Profil rempli', width: 12, value: (r) => (r.hasProfile ? 'oui' : 'non') },
      ],
      rows,
    );
  }

  @RequirePermission(P.graduates)
  @Get('records/import/template')
  async template(@Res() res: Response): Promise<void> {
    const buffer = await this.graduates.template();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="modele-import-anciens.xlsx"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }

  @RequirePermission(P.graduates)
  @Post('records/import')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(upload)
  import(@UploadedFile() file: UploadedImage | undefined) {
    return this.graduates.import(file);
  }

  @RequirePermission(P.graduates)
  @Patch('records/:id')
  updateRecord(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(alumniRecordUpdateSchema)) body: AlumniRecordUpdateInput,
  ) {
    return this.graduates.update(id, body);
  }

  @RequirePermission(P.graduates)
  @Delete('records/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeRecord(@Param('id', idPipe) id: string): Promise<void> {
    await this.graduates.remove(id);
  }

  // ─── Statistiques et annuaire ───

  @RequirePermission(P.stats)
  @Get('stats')
  stats() {
    return this.alumni.stats();
  }

  @RequirePermission(P.stats)
  @Get('stats/export')
  async exportStats(@Res() res: Response): Promise<void> {
    const stats = await this.alumni.stats();
    const count = (r: AlumniStatsRowDto, s: (typeof ALUMNI_SITUATIONS)[number]) =>
      r.masked ? 'masqué' : (r.situations?.[s] ?? 0);
    await sendXlsx(
      res,
      'insertion-anciens',
      'Insertion',
      [
        { header: 'Formation', width: 36, value: (r) => r.programName },
        {
          header: 'Année',
          width: 10,
          value: (r) => (r.graduationYear ? r.graduationYear : 'Toutes'),
        },
        { header: 'Diplômés', width: 10, value: (r) => r.graduates },
        { header: 'Réponses', width: 10, value: (r) => r.respondents },
        ...ALUMNI_SITUATIONS.map((s) => ({
          header: ALUMNI_SITUATION_LABELS[s],
          width: 16,
          value: (r: AlumniStatsRowDto) => count(r, s),
        })),
        {
          header: 'Taux d’insertion (%)',
          width: 16,
          value: (r) => (r.masked ? 'masqué' : r.insertionRate),
        },
      ],
      [...stats.rows, stats.totals],
    );
  }

  @RequirePermission(P.directory)
  @Get('directory')
  directory(@Query(new ZodValidationPipe(alumniDirectoryQuerySchema)) query: AlumniDirectoryQuery) {
    return this.alumni.directory(query);
  }

  // ─── Offres ───

  @RequirePermission(P.offers)
  @Get('offers')
  listOffers(
    @Query(new ZodValidationPipe(alumniOfferListQuerySchema)) query: AlumniOfferListQuery,
  ) {
    return this.offers.list(query);
  }

  @RequirePermission(P.offers)
  @Post('offers')
  createOffer(@Body(new ZodValidationPipe(alumniOfferSchema)) body: AlumniOfferInput) {
    return this.offers.create(body);
  }

  @RequirePermission(P.offers)
  @Put('offers/:id')
  updateOffer(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(alumniOfferSchema)) body: AlumniOfferInput,
  ) {
    return this.offers.update(id, body);
  }

  @RequirePermission(P.offers)
  @Post('offers/:id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@Param('id', idPipe) id: string) {
    return this.offers.publish(id);
  }

  @RequirePermission(P.offers)
  @Post('offers/:id/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('id', idPipe) id: string) {
    return this.offers.close(id);
  }
}

/** Espace anciens du compte connecté (portail étudiant) : diplômes, profil, consentement, offres. */
@Controller('alumni/me')
export class MyAlumniController {
  constructor(
    private readonly alumni: AlumniService,
    private readonly offers: OffersService,
  ) {}

  @RequirePermission(P.self)
  @Get()
  me() {
    return this.alumni.me();
  }

  @RequirePermission(P.self)
  @Put('profile')
  save(@Body(new ZodValidationPipe(alumniProfileSchema)) body: AlumniProfileInput) {
    return this.alumni.saveProfile(body);
  }

  @RequirePermission(P.self)
  @Delete('profile')
  @HttpCode(HttpStatus.OK)
  withdraw() {
    return this.alumni.withdrawConsent();
  }

  @RequirePermission(P.self)
  @Get('offers')
  async myOffers(
    @Query(new ZodValidationPipe(alumniOfferListQuerySchema)) query: AlumniOfferListQuery,
  ) {
    return this.offers.forAlumni(query, await this.alumni.ownProgramIds());
  }
}
