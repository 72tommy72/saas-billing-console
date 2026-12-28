import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { AuthThrottle } from '../../common/decorators/auth-throttle.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RequireRole } from '../../common/decorators/require-role.decorator';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiBody, ApiJoiQuery } from '../../common/swagger';
import { idParam } from '../../common/validation';
import { InvitationService } from './invitation.service';
import {
  AcceptInvitationInput,
  acceptInvitationSchema,
  CreateInvitationInput,
  createInvitationSchema,
  InvitationTokenInput,
  invitationTokenBodySchema,
  ListInvitationsQuery,
  listInvitationsQuerySchema,
} from './validation/invitation.schemas';

@ApiTags('Invitations')
@Controller('invitations')
export class InvitationController {
  constructor(private readonly invitations: InvitationService) {}

  @RequireRole(Role.ADMIN)
  @AuthThrottle()
  @Post()
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Invite someone by email (ADMIN). Holds a seat until accepted, revoked or expired',
  })
  @ApiJoiBody(createInvitationSchema)
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new JoiValidationPipe({ body: createInvitationSchema }))
    body: CreateInvitationInput,
  ) {
    return this.invitations.create(actor, body);
  }

  @RequireRole(Role.ADMIN)
  @Get()
  @ApiBearerAuth()
  @ApiOperation({
    summary: "The company's invitations, newest first (ADMIN)",
  })
  @ApiJoiQuery(listInvitationsQuerySchema)
  list(
    @CurrentUser() actor: AuthUser,
    @Query(new JoiValidationPipe({ query: listInvitationsQuerySchema }))
    query: ListInvitationsQuery,
  ) {
    return this.invitations.list(actor, query);
  }

  @RequireRole(Role.ADMIN)
  @AuthThrottle()
  @Post(':id/resend')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Email a new link with a fresh expiry (ADMIN); the previous link stops working',
  })
  resend(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.invitations.resend(actor, param.id);
  }

  @RequireRole(Role.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a pending invitation (ADMIN)' })
  async revoke(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ): Promise<void> {
    await this.invitations.revoke(actor, param.id);
  }

  @Public()
  @AuthThrottle()
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'What the accept page shows for an invitation link (company, email, role)',
  })
  @ApiJoiBody(invitationTokenBodySchema)
  preview(
    @Body(new JoiValidationPipe({ body: invitationTokenBodySchema }))
    body: InvitationTokenInput,
  ) {
    return this.invitations.preview(body.token);
  }

  @Public()
  @AuthThrottle()
  @Post('accept')
  @ApiOperation({
    summary:
      'Accept an invitation: choose a name and password; returns a signed-in token pair',
  })
  @ApiJoiBody(acceptInvitationSchema)
  accept(
    @Body(new JoiValidationPipe({ body: acceptInvitationSchema }))
    body: AcceptInvitationInput,
  ) {
    return this.invitations.accept(body);
  }
}
