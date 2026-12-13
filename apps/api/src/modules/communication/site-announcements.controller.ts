import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import {
  siteAnnouncementSchema,
  uuidSchema,
  type SiteAnnouncementInput,
} from '@educore/validation';
import { z } from 'zod';
import { Public, RequirePermission } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { CommunicationPermissions as P } from './communication.permissions';
import { SiteAnnouncementsService } from './site-announcements.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const bodyPipe = new ZodValidationPipe(siteAnnouncementSchema);
const slugPipe = new ZodValidationPipe(
  z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/, 'Adresse invalide.'),
);

/** Gestion du bandeau du site public : /api/v1/communication/site-announcements (D-92). */
@Controller('communication/site-announcements')
export class SiteAnnouncementsController {
  constructor(private readonly announcements: SiteAnnouncementsService) {}

  @RequirePermission(P.site)
  @Get()
  list() {
    return this.announcements.list();
  }

  @RequirePermission(P.site)
  @Post()
  create(@Body(bodyPipe) body: SiteAnnouncementInput) {
    return this.announcements.create(body);
  }

  @RequirePermission(P.site)
  @Put(':id')
  update(@Param('id', idPipe) id: string, @Body(bodyPipe) body: SiteAnnouncementInput) {
    return this.announcements.update(id, body);
  }

  @RequirePermission(P.site)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', idPipe) id: string) {
    return this.announcements.remove(id);
  }
}

/** Lecture par le site public, sans session : /api/v1/public/site/:slug/announcements. */
@Controller('public/site/:slug')
export class PublicSiteController {
  constructor(private readonly announcements: SiteAnnouncementsService) {}

  @Public()
  @Get('announcements')
  announcementsList(@Param('slug', slugPipe) slug: string) {
    return this.announcements.publicList(slug);
  }
}
