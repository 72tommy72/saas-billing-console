import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import type { AppRequest } from '../../common/app-request';
import { EntitlementsService } from './entitlements.service';

export const REQUIRED_FEATURE_KEY = 'requiredFeature';

/** Blocks the route unless the caller's plan enables the required feature. */
@Injectable()
export class EntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlements: EntitlementsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const feature = this.reflector.getAllAndOverride<string | undefined>(
      REQUIRED_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!feature) return true;

    const user = context.switchToHttp().getRequest<AppRequest>().user;
    if (!user) throw new UnauthorizedException({ code: 'AUTH_REQUIRED' });
    // Platform operators are never limited by a tenant plan.
    if (user.role === Role.SUPER_ADMIN) return true;

    if (!(await this.entitlements.hasFeature(user.companyId, feature))) {
      throw new ForbiddenException({
        code: 'FEATURE_NOT_AVAILABLE',
        message: `Your current plan does not include "${feature}"`,
        details: { feature },
      });
    }
    return true;
  }
}
