import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  acceptInvitationSchema,
  createInvitationSchema,
  invitationTokenSchema,
  type AcceptInvitationInput,
  type CreateInvitationInput,
} from '@educore/validation';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';
import { Public, RequirePermission } from './decorators';
import { InvitationService } from './invitation.service';

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationService) {}

  @RequirePermission('users.user.invite')
  @Post()
  create(@Body(new ZodValidationPipe(createInvitationSchema)) body: CreateInvitationInput) {
    return this.invitations.create(body);
  }

  @RequirePermission('users.user.invite')
  @Post(':id/resend')
  resend(@Param('id', ParseUUIDPipe) id: string) {
    return this.invitations.resend(id);
  }

  @RequirePermission('users.user.invite')
  @Post(':id/revoke')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.invitations.revoke(id);
  }

  @Public()
  @Get(':token')
  preview(@Param('token', new ZodValidationPipe(invitationTokenSchema)) token: string) {
    return this.invitations.preview(token);
  }

  @Public()
  @Post('accept')
  @HttpCode(HttpStatus.NO_CONTENT)
  async accept(
    @Body(new ZodValidationPipe(acceptInvitationSchema)) body: AcceptInvitationInput,
  ): Promise<void> {
    await this.invitations.accept(body);
  }
}
