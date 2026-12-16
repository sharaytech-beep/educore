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
  MATERIAL_MAX_BYTES,
  courseMaterialListQuerySchema,
  courseMaterialSchema,
  materialSubmissionSchema,
  submissionFeedbackSchema,
  guardianRightsSchema,
  portalSettingsSchema,
  selfProfileSchema,
  uuidSchema,
  type CourseMaterialInput,
  type CourseMaterialListQuery,
  type MaterialSubmissionInput,
  type SubmissionFeedbackInput,
  type GuardianRightsInput,
  type PortalSettingsInput,
  type SelfProfileInput,
} from '@educore/validation';
import type { Response } from 'express';
import { Authenticated, RequirePermission } from '../../core/auth/decorators';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { PortalPermissions as P } from './portal.permissions';
import { PortalService } from './portal.service';

const idPipe = new ZodValidationPipe(uuidSchema);

@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  /** Portails du compte (étudiant, enseignant, parent) : redirection après connexion, sélection d'un enfant. */
  @Authenticated()
  @Get('me')
  me() {
    return this.portal.me();
  }

  @RequirePermission(P.settingsRead)
  @Get('settings')
  settings() {
    return this.portal.settings();
  }

  @RequirePermission(P.settingsUpdate)
  @Put('settings')
  updateSettings(@Body(new ZodValidationPipe(portalSettingsSchema)) body: PortalSettingsInput) {
    return this.portal.updateSettings(body);
  }

  /** Coordonnées modifiables et tuteurs de l'étudiant connecté. */
  @RequirePermission(P.updateSelf)
  @Get('profile')
  profile() {
    return this.portal.profile();
  }

  @RequirePermission(P.updateSelf)
  @Patch('profile')
  updateProfile(@Body(new ZodValidationPipe(selfProfileSchema)) body: SelfProfileInput) {
    return this.portal.updateProfile(body);
  }

  @RequirePermission(P.updateSelf)
  @Patch('profile/guardians/:linkId')
  setGuardianRights(
    @Param('linkId', idPipe) linkId: string,
    @Body(new ZodValidationPipe(guardianRightsSchema)) body: GuardianRightsInput,
  ) {
    return this.portal.setGuardianRights(linkId, body);
  }
}

@Controller('course-materials')
export class CourseMaterialsController {
  constructor(private readonly portal: PortalService) {}

  @RequirePermission(P.materialRead)
  @Get()
  list(
    @Query(new ZodValidationPipe(courseMaterialListQuerySchema)) query: CourseMaterialListQuery,
  ) {
    return this.portal.listMaterials(query);
  }

  @RequirePermission(P.materialPublish)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MATERIAL_MAX_BYTES, files: 1, fields: 8 } }),
  )
  publish(
    @Body(new ZodValidationPipe(courseMaterialSchema)) body: CourseMaterialInput,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.portal.publishMaterial(body, file);
  }

  @RequirePermission(P.materialRead)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.portal.material(id);
  }

  /** Téléchargement (pièce jointe : les formats Office ne s'affichent pas dans le navigateur). */
  @RequirePermission(P.materialRead)
  @Get(':id/file')
  async file(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendAttachment(res, await this.portal.materialFile(id));
  }

  /** Rendu d'un exercice par l'étudiant de la classe (D-107). */
  @RequirePermission(P.materialRead)
  @Post(':id/submission')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MATERIAL_MAX_BYTES, files: 1, fields: 2 } }),
  )
  submit(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(materialSubmissionSchema)) body: MaterialSubmissionInput,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.portal.submit(id, body, file);
  }

  /** Rendus d'un exercice (enseignant de la classe, direction). */
  @RequirePermission(P.materialPublish)
  @Get(':id/submissions')
  submissions(@Param('id', idPipe) id: string) {
    return this.portal.submissions(id);
  }

  @RequirePermission(P.materialRead)
  @Get(':id/submissions/:submissionId/file')
  async submissionFile(
    @Param('id', idPipe) id: string,
    @Param('submissionId', idPipe) submissionId: string,
    @Res() res: Response,
  ): Promise<void> {
    sendAttachment(res, await this.portal.submissionFile(id, submissionId));
  }

  @RequirePermission(P.materialPublish)
  @Post(':id/submissions/:submissionId/feedback')
  @HttpCode(HttpStatus.OK)
  feedback(
    @Param('id', idPipe) id: string,
    @Param('submissionId', idPipe) submissionId: string,
    @Body(new ZodValidationPipe(submissionFeedbackSchema)) body: SubmissionFeedbackInput,
  ) {
    return this.portal.review(id, submissionId, body);
  }

  @RequirePermission(P.materialPublish)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.portal.removeMaterial(id);
  }
}

/** Fichier en pièce jointe, jamais interprété par le navigateur. */
function sendAttachment(
  res: Response,
  file: { mimeType: string; buffer: Buffer; fileName: string },
): void {
  res.set({
    'Content-Type': file.mimeType,
    'Content-Length': String(file.buffer.length),
    'Content-Disposition': `attachment; filename="${file.fileName.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'no-store',
  });
  res.status(200).end(file.buffer);
}
