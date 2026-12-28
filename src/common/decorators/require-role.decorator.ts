import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const REQUIRED_ROLE_KEY = 'requiredRole';

/**
 * Minimum role required for a route. Roles are hierarchical:
 * SUPER_ADMIN > ADMIN > USER (see ROLE_RANK).
 */
export const RequireRole = (role: Role) => SetMetadata(REQUIRED_ROLE_KEY, role);
