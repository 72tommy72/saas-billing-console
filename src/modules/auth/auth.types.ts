import type { Role } from '@prisma/client';
import type { TokenPair } from './token.service';

export interface AuthUserView {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  companyId: string;
}

/** A signed-in session: the token pair plus who it belongs to. */
export interface AuthResult extends TokenPair {
  user: AuthUserView;
}

/**
 * Returned by POST /auth/login instead of tokens when the account has two-factor
 * authentication: the client sends `mfaToken` + a code to POST /auth/login/mfa.
 */
export interface MfaChallenge {
  mfaRequired: true;
  mfaToken: string;
  /** Seconds the challenge stays valid. */
  expiresIn: number;
}

export type LoginResult = AuthResult | MfaChallenge;

export function toAuthUserView(user: AuthUserView): AuthUserView {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    companyId: user.companyId,
  };
}
