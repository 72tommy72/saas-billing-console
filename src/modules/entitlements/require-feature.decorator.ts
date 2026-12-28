import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { EntitlementGuard, REQUIRED_FEATURE_KEY } from './entitlement.guard';

/** Requires the caller's current plan to enable `feature` (see Plan.features). */
export const RequireFeature = (feature: string) =>
  applyDecorators(
    SetMetadata(REQUIRED_FEATURE_KEY, feature),
    UseGuards(EntitlementGuard),
  );
