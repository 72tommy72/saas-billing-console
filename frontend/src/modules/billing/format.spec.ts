import { describe, expect, it } from 'vitest';
import { csvCell, featureLabels, money, seatSummary } from './format';

describe('billing presentation', () => {
  it('formats Stripe amounts in the correct minor units', () => {
    expect(money(2900, 'usd')).toBe('$29.00');
    expect(money(2900, 'jpy')).toBe('¥2,900');
    expect(money(1500, 'isk')).toBe('ISK 15');
  });
  it('accounts for pending reserved seats', () => {
    expect(
      seatSummary({
        hasActiveSubscription: true,
        subscriptionStatus: 'ACTIVE',
        features: {},
        plan: null,
        limits: { maxUsers: 10 },
        usage: { users: 7, pendingInvitations: 2 },
      }),
    ).toMatchObject({
      usedText: '9 of 10 used',
      percent: 90,
      remainingText: '1 seat remaining',
    });
  });
  it('only displays features the API says are enabled', () => {
    expect(
      featureLabels({ maxUsers: 10, auditLog: true, usageMetering: false }),
    ).toEqual(['Up to 10 team members', 'Audit log']);
  });
  it('escapes cells as text rather than spreadsheet formulas', () => {
    expect(csvCell('="unexpected"')).toBe(
      '"\'= ""unexpected"""'.replace('= ', '='),
    );
    expect(csvCell('ACME-0012')).toBe('"ACME-0012"');
  });
});
