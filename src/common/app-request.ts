import type { Request } from 'express';
import type { Role } from '@prisma/client';

/** The authenticated principal attached to the request by JwtAuthGuard. */
export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  companyId: string;
  /** Two-factor authentication is set up (sign-in requires a second factor). */
  mfaEnabled: boolean;
}

export interface AppRequest extends Request {
  user?: AuthUser;
  requestId?: string;
  rawBody?: Buffer;
}
