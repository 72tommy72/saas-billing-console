import { isFeatureEnabled, parseFeatures } from './entitlements.service';

describe('entitlement helpers', () => {
  it('treats true, positive numbers and non-empty strings as enabled', () => {
    const features = { a: true, b: false, c: 3, d: 0, e: 'tier-1', f: '' };
    expect(
      ['a', 'b', 'c', 'd', 'e', 'f', 'missing'].filter((k) =>
        isFeatureEnabled(features, k),
      ),
    ).toEqual(['a', 'c', 'e']);
  });

  it('keeps only primitive feature values from stored JSON', () => {
    expect(
      parseFeatures({ maxUsers: 5, sso: true, nested: { x: 1 }, list: [1] }),
    ).toEqual({ maxUsers: 5, sso: true });
    expect(parseFeatures(null)).toEqual({});
    expect(parseFeatures([1, 2])).toEqual({});
  });
});
