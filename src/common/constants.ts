import { Role, SubscriptionStatus } from '@prisma/client';

/** Higher rank includes the permissions of every lower rank. */
export const ROLE_RANK: Record<Role, number> = {
  [Role.USER]: 1,
  [Role.ADMIN]: 2,
  [Role.SUPER_ADMIN]: 3,
};

/** Subscriptions that are still "the company's subscription" (not finished). */
export const LIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.INCOMPLETE,
  SubscriptionStatus.TRIALING,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.PAST_DUE,
  SubscriptionStatus.UNPAID,
  SubscriptionStatus.PAUSED,
];

/**
 * Subscriptions that grant access to plan features. PAST_DUE keeps access while
 * Stripe retries the payment (grace period); UNPAID / PAUSED / CANCELED do not.
 */
export const ENTITLED_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.TRIALING,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.PAST_DUE,
];

/**
 * A company with a subscription in one of these statuses cannot start a new Checkout
 * (it must change plan instead). INCOMPLETE is excluded: an abandoned payment must not
 * lock the company out of retrying.
 */
export const CHECKOUT_BLOCKING_STATUSES: SubscriptionStatus[] =
  LIVE_SUBSCRIPTION_STATUSES.filter((s) => s !== SubscriptionStatus.INCOMPLETE);

/** Subscriptions that can be cancelled or changed through the API. */
export const MANAGEABLE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.TRIALING,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.PAST_DUE,
  SubscriptionStatus.UNPAID,
  SubscriptionStatus.PAUSED,
];
