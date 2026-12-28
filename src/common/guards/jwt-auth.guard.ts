import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import type { AppRequest, AuthUser } from '../app-request';
import { ALLOW_WITHOUT_MFA_KEY } from '../decorators/allow-without-mfa.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { requestContext } from '../request-context';

export const SESSION_COOKIE = 'saas_session';

export interface AccessTokenPayload {
  sub: string;
  companyId: string;
  role: Role;
  typ: 'access';
  /** Issued-at (seconds), set by the JWT library. */
  iat?: number;
}

/**
 * Global authentication guard. Every route requires a valid `Authorization: Bearer <jwt>`
 * unless it is marked @Public(). The user is re-loaded on every request so that deleted
 * users, role changes and deactivated companies take effect immediately.
 *
 * With REQUIRE_SUPER_ADMIN_MFA (the default), a SUPER_ADMIN who has not set up
 * two-factor authentication can only use @AllowWithoutMfa() routes.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly superAdminMfaRequired: boolean;

  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    config: ConfigService<EnvVars, true>,
  ) {
    this.superAdminMfaRequired = config.get('REQUIRE_SUPER_ADMIN_MFA', {
      infer: true,
    });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<AppRequest>();
    const token = this.extractBearerToken(request);

    if (!token) {
      if (isPublic) return true;
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Missing bearer token',
      });
    }

    const user = await this.resolveUser(token);
    if (!user) {
      // An expired/invalid token on a public route is treated as anonymous.
      if (isPublic) return true;
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired access token',
      });
    }

    if (
      this.superAdminMfaRequired &&
      user.role === Role.SUPER_ADMIN &&
      !user.mfaEnabled
    ) {
      // Public routes simply treat the caller as anonymous.
      if (isPublic) return true;
      const allowed = this.reflector.getAllAndOverride<boolean>(
        ALLOW_WITHOUT_MFA_KEY,
        [context.getHandler(), context.getClass()],
      );
      if (!allowed) {
        throw new ForbiddenException({
          code: 'MFA_ENROLLMENT_REQUIRED',
          message:
            'Platform administrators must set up two-factor authentication first (POST /api/v1/auth/mfa/setup)',
        });
      }
    }

    request.user = user;
    const store = requestContext.getStore();
    if (store) {
      store.userId = user.id;
      store.companyId = user.companyId;
    }
    return true;
  }

  private extractBearerToken(request: AppRequest): string | undefined {
    const header = request.headers.authorization;
    if (header) {
      const [scheme, value] = header.split(' ');
      if (scheme?.toLowerCase() === 'bearer' && value) return value;
    }
    // The console keeps no token in the browser: the API hands it an httpOnly
    // session cookie on sign-in and reads it back here.
    const cookieHeader = request.headers.cookie;
    if (!cookieHeader) return undefined;
    const match = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
    return match ? decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)) : undefined;
  }

  private async resolveUser(token: string): Promise<AuthUser | null> {
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      return null;
    }
    if (payload.typ !== 'access' || !payload.sub) return null;

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        companyId: true,
        mfaEnabledAt: true,
        sessionsValidFrom: true,
        company: { select: { deletedAt: true } },
      },
    });
    if (!user || user.company.deletedAt) return null;
    // "Sign out everywhere" (password change or reset, two-factor turned on or reset,
    // token theft) also ends access tokens issued before it, not just refresh tokens.
    if (
      user.sessionsValidFrom &&
      (payload.iat === undefined ||
        payload.iat < Math.floor(user.sessionsValidFrom.getTime() / 1000))
    ) {
      return null;
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      companyId: user.companyId,
      mfaEnabled: user.mfaEnabledAt !== null,
    };
  }
}
