import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { AppRequest, AuthUser } from '../app-request';

/** Injects the authenticated user. Throws 401 when used on an anonymous request. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest<AppRequest>();
    if (!request.user) throw new UnauthorizedException();
    return request.user;
  },
);

/** Injects the authenticated user or undefined (for public routes). */
export const OptionalUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<AppRequest>().user,
);
