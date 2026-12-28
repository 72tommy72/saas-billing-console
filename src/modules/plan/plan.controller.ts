import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthUser } from '../../common/app-request';
import {
  CurrentUser,
  OptionalUser,
} from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RequireRole } from '../../common/decorators/require-role.decorator';
import { JoiValidationPipe } from '../../common/pipes/joi-validation.pipe';
import { ApiJoiBody, ApiJoiQuery } from '../../common/swagger';
import { idParam } from '../../common/validation';
import { PlanService } from './plan.service';
import {
  CreatePlanInput,
  createPlanSchema,
  ListPlansQuery,
  listPlansQuerySchema,
  UpdatePlanInput,
  updatePlanSchema,
} from './validation/plan.schemas';

@ApiTags('Plans')
@Controller('plans')
export class PlanController {
  constructor(private readonly plans: PlanService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary:
      'Active plans (public). SUPER_ADMIN may pass includeInactive=true.',
  })
  @ApiJoiQuery(listPlansQuerySchema)
  list(
    @OptionalUser() viewer: AuthUser | undefined,
    @Query(new JoiValidationPipe({ query: listPlansQuerySchema }))
    query: ListPlansQuery,
  ) {
    return this.plans.list(query, viewer);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'A single active plan (public)' })
  get(
    @OptionalUser() viewer: AuthUser | undefined,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.plans.get(param.id, viewer);
  }

  @Post()
  @RequireRole(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create a plan and its Stripe product/price (SUPER_ADMIN)',
  })
  @ApiJoiBody(createPlanSchema)
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new JoiValidationPipe({ body: createPlanSchema }))
    body: CreatePlanInput,
  ) {
    return this.plans.create(actor, body);
  }

  @Patch(':id')
  @RequireRole(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Update a plan (SUPER_ADMIN). Price changes create a new Stripe price; existing subscribers keep theirs.',
  })
  @ApiJoiBody(updatePlanSchema)
  update(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
    @Body(new JoiValidationPipe({ body: updatePlanSchema }))
    body: UpdatePlanInput,
  ) {
    return this.plans.update(actor, param.id, body);
  }

  @Delete(':id')
  @RequireRole(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Archive a plan (SUPER_ADMIN). Plans are never hard-deleted.',
  })
  archive(
    @CurrentUser() actor: AuthUser,
    @Param(new JoiValidationPipe(idParam)) param: { id: string },
  ) {
    return this.plans.archive(actor, param.id);
  }
}
