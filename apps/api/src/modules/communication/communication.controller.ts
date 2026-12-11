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
  Query,
} from '@nestjs/common';
import {
  announcementListQuerySchema,
  announcementSchema,
  communicationSettingsSchema,
  contactQuerySchema,
  conversationSchema,
  deliveryListQuerySchema,
  listQuerySchema,
  messageSchema,
  notificationTemplateSchema,
  preferencesSchema,
  templatePreviewSchema,
  uuidSchema,
  withdrawAnnouncementSchema,
  type AnnouncementInput,
  type AnnouncementListQuery,
  type CommunicationSettingsInput,
  type ContactQuery,
  type ConversationInput,
  type DeliveryListQuery,
  type ListQuery,
  type MessageInput,
  type NotificationTemplateInput,
  type PreferencesInput,
  type TemplatePreviewInput,
  type WithdrawAnnouncementInput,
} from '@educore/validation';
import { Authenticated, RequirePermission } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { AnnouncementsService } from './announcements.service';
import { CommunicationPermissions as P } from './communication.permissions';
import { MessagingService } from './messaging.service';
import { CommunicationTemplatesService } from './templates.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const announcementListPipe = new ZodValidationPipe(announcementListQuerySchema);

@Controller('communication')
export class CommunicationController {
  constructor(
    private readonly templates: CommunicationTemplatesService,
    private readonly announcements: AnnouncementsService,
    private readonly messaging: MessagingService,
  ) {}

  // ─── Modèles et réglages ───

  @RequirePermission(P.templates)
  @Get('events')
  events() {
    return this.templates.events();
  }

  @RequirePermission(P.templates)
  @Put('templates/:eventKey/:channel')
  saveTemplate(
    @Param('eventKey') eventKey: string,
    @Param('channel') channel: string,
    @Body(new ZodValidationPipe(notificationTemplateSchema)) body: NotificationTemplateInput,
  ) {
    return this.templates.saveTemplate(eventKey, channel, body);
  }

  @RequirePermission(P.templates)
  @Delete('templates/:eventKey/:channel')
  resetTemplate(@Param('eventKey') eventKey: string, @Param('channel') channel: string) {
    return this.templates.resetTemplate(eventKey, channel);
  }

  @RequirePermission(P.templates)
  @Post('templates/:eventKey/:channel/preview')
  @HttpCode(HttpStatus.OK)
  preview(
    @Param('eventKey') eventKey: string,
    @Param('channel') channel: string,
    @Body(new ZodValidationPipe(templatePreviewSchema)) body: TemplatePreviewInput,
  ) {
    return this.templates.preview(eventKey, channel, body);
  }

  @RequirePermission(P.templates)
  @Get('settings')
  settings() {
    return this.templates.settings();
  }

  @RequirePermission(P.templates)
  @Put('settings')
  saveSettings(
    @Body(new ZodValidationPipe(communicationSettingsSchema)) body: CommunicationSettingsInput,
  ) {
    return this.templates.saveSettings(body);
  }

  // ─── Préférences (utilisateur connecté) ───

  @Authenticated()
  @Get('preferences')
  preferences() {
    return this.templates.preferences();
  }

  @Authenticated()
  @Put('preferences')
  savePreferences(@Body(new ZodValidationPipe(preferencesSchema)) body: PreferencesInput) {
    return this.templates.savePreferences(body);
  }

  // ─── Journal des envois ───

  @RequirePermission(P.deliveries)
  @Get('deliveries')
  deliveries(@Query(new ZodValidationPipe(deliveryListQuerySchema)) query: DeliveryListQuery) {
    return this.templates.deliveries(query);
  }

  @RequirePermission(P.deliveries)
  @Post('deliveries/:id/retry')
  @HttpCode(HttpStatus.OK)
  retry(@Param('id', idPipe) id: string) {
    return this.templates.retry(id);
  }

  // ─── Annonces ───

  @Authenticated()
  @Get('announcements')
  received(@Query(announcementListPipe) query: AnnouncementListQuery) {
    return this.announcements.received(query);
  }

  @RequirePermission(P.announce)
  @Get('announcements/manage')
  manage(@Query(announcementListPipe) query: AnnouncementListQuery) {
    return this.announcements.manage(query);
  }

  @RequirePermission(P.announce)
  @Get('announcements/targets')
  targets() {
    return this.announcements.targets();
  }

  @RequirePermission(P.announce)
  @Post('announcements')
  publish(@Body(new ZodValidationPipe(announcementSchema)) body: AnnouncementInput) {
    return this.announcements.publish(body);
  }

  @Authenticated()
  @Get('announcements/:id')
  announcement(@Param('id', idPipe) id: string) {
    return this.announcements.get(id);
  }

  @RequirePermission(P.announce)
  @Post('announcements/:id/withdraw')
  @HttpCode(HttpStatus.OK)
  withdraw(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(withdrawAnnouncementSchema)) body: WithdrawAnnouncementInput,
  ) {
    return this.announcements.withdraw(id, body);
  }

  // ─── Messagerie ───

  @RequirePermission(P.message)
  @Get('contacts')
  contacts(@Query(new ZodValidationPipe(contactQuerySchema)) query: ContactQuery) {
    return this.messaging.contacts(query.q);
  }

  @RequirePermission(P.message)
  @Get('conversations')
  conversations(@Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery) {
    return this.messaging.list(query);
  }

  @RequirePermission(P.message)
  @Post('conversations')
  createConversation(@Body(new ZodValidationPipe(conversationSchema)) body: ConversationInput) {
    return this.messaging.create(body);
  }

  @RequirePermission(P.message)
  @Get('conversations/:id')
  conversation(@Param('id', idPipe) id: string) {
    return this.messaging.get(id);
  }

  @RequirePermission(P.message)
  @Post('conversations/:id/messages')
  reply(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(messageSchema)) body: MessageInput,
  ) {
    return this.messaging.reply(id, body);
  }

  @Authenticated()
  @Get('summary')
  summary() {
    return this.messaging.summary();
  }
}
