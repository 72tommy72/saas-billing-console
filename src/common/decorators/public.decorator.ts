import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Opts a route out of authentication. A valid bearer token, when present, is still
 * resolved so public routes can adapt to the caller (e.g. super admins see more).
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
