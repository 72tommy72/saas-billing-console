import { SetMetadata } from '@nestjs/common';

export const ALLOW_WITHOUT_MFA_KEY = 'allowWithoutMfa';

/**
 * Routes a SUPER_ADMIN may call before enrolling in two-factor authentication
 * (REQUIRE_SUPER_ADMIN_MFA): enough to see who they are, secure the account and leave.
 */
export const AllowWithoutMfa = () => SetMetadata(ALLOW_WITHOUT_MFA_KEY, true);
