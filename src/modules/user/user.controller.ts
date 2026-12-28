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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireRole } from '../../common/decorators/require-role.decorator';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiBody, ApiJoiQuery } from '../../common/swagger';
import { idParam } from '../../common/validation';
import { UserService } from './user.service';
import {
  CreateUserInput,
  createUserSchema,
  ListUsersQuery,
  listUsersQuerySchema,
  UpdateUserInput,
  updateUserSchema,
} from './validation/user.schemas';

@ApiTags('Users')
@ApiBearerAuth()
@RequireRole(Role.ADMIN)
@Controller('users')
export class UserController {
  constructor(private readonly users: UserService) {}

  @Get()
  @ApiOperation({ summary: "List the company's users (ADMIN)" })
  @ApiJoiQuery(listUsersQuerySchema)
  list(
    @CurrentUser() actor: AuthUser,
    @Query(new JoiValidationPipe({ query: listUsersQuerySchema }))
    query: ListUsersQuery,
  ) {
    return this.users.list(actor, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a user of the company (ADMIN)' })
  get(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.users.get(actor, param.id);
  }

  @Post()
  @ApiOperation({
    summary: 'Add a user to the company (ADMIN; counts against maxUsers)',
  })
  @ApiJoiBody(createUserSchema)
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new JoiValidationPipe({ body: createUserSchema }))
    body: CreateUserInput,
  ) {
    return this.users.create(actor, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a user of the company (ADMIN)' })
  @ApiJoiBody(updateUserSchema)
  update(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
    @Body(new JoiValidationPipe({ body: updateUserSchema }))
    body: UpdateUserInput,
  ) {
    return this.users.update(actor, param.id, body);
  }

  @Delete(':id/mfa')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      "Reset a member's two-factor authentication and sign them out (ADMIN)",
  })
  async resetMfa(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ): Promise<void> {
    await this.users.resetMfa(actor, param.id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a user from the company (ADMIN)' })
  async remove(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ): Promise<void> {
    await this.users.remove(actor, param.id);
  }
}
