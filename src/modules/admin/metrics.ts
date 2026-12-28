import { BillingInterval } from '@prisma/client';
import { monthlyAmount } from '../stripe/stripe.mappers';

export interface RevenueGroup {
  currency: string | null;
  interval: BillingInterval | null;
  unitAmountSum: number;
}

/**
 * Monthly recurring revenue per currency (minor units, rounded), from grouped
 * subscription price snapshots. Amounts in different currencies are never summed.
 */
export function computeMrr(groups: RevenueGroup[]): Record<string, number> {
  const mrr: Record<string, number> = {};
  for (const group of groups) {
    if (!group.currency || !group.interval) continue;
    mrr[group.currency] =
      (mrr[group.currency] ?? 0) +
      monthlyAmount(group.unitAmountSum, group.interval);
  }
  for (const currency of Object.keys(mrr))
    mrr[currency] = Math.round(mrr[currency]);
  return mrr;
}
