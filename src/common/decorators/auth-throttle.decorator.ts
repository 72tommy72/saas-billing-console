import { SetMetadata } from '@nestjs/common';

export const AUTH_THROTTLE_KEY = 'authThrottle';

/**
 * Marks credential-handling routes (login, register, refresh) so the global
 * throttler applies the stricter AUTH_THROTTLE_LIMIT instead of THROTTLE_LIMIT.
 */
export const AuthThrottle = () => SetMetadata(AUTH_THROTTLE_KEY, true);
