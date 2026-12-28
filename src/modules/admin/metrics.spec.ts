import { BillingInterval } from '@prisma/client';
import { computeMrr } from './metrics';

describe('computeMrr', () => {
  it('normalises intervals and never mixes currencies', () => {
    expect(
      computeMrr([
        {
          currency: 'usd',
          interval: BillingInterval.MONTH,
          unitAmountSum: 5000,
        },
        {
          currency: 'usd',
          interval: BillingInterval.YEAR,
          unitAmountSum: 24000,
        },
        {
          currency: 'eur',
          interval: BillingInterval.MONTH,
          unitAmountSum: 900,
        },
      ]),
    ).toEqual({ usd: 7000, eur: 900 });
  });

  it('skips groups without a price snapshot and rounds to minor units', () => {
    expect(
      computeMrr([
        { currency: null, interval: BillingInterval.MONTH, unitAmountSum: 100 },
        {
          currency: 'usd',
          interval: BillingInterval.YEAR,
          unitAmountSum: 1000,
        },
      ]),
    ).toEqual({ usd: 83 });
  });
});
