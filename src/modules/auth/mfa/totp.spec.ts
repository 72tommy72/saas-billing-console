import {
  base32Decode,
  base32Encode,
  generateRecoveryCode,
  hotp,
  looksLikeRecoveryCode,
  normalizeRecoveryCode,
  otpauthUrl,
  timeStep,
  totp,
  verifyTotp,
} from './totp';

// RFC 6238 Appendix B uses this ASCII secret for its SHA-1 test vectors.
const RFC_SECRET = Buffer.from('12345678901234567890', 'ascii');

describe('base32 (RFC 4648)', () => {
  it.each([
    ['', ''],
    ['f', 'MY'],
    ['fo', 'MZXQ'],
    ['foo', 'MZXW6'],
    ['foob', 'MZXW6YQ'],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI'],
  ])('encodes %j as %s (unpadded)', (plain, encoded) => {
    expect(base32Encode(Buffer.from(plain))).toBe(encoded);
    expect(base32Decode(encoded).toString()).toBe(plain);
  });

  it('decodes loosely: lower case, spaces, hyphens and padding', () => {
    expect(base32Decode('mzxw 6ytb-oi======').toString()).toBe('foobar');
  });

  it('round-trips random secrets and rejects invalid characters', () => {
    const secret = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255, 7]);
    expect(base32Decode(base32Encode(secret))).toEqual(secret);
    expect(() => base32Decode('ABC1')).toThrow('Invalid base32 character');
  });
});

describe('HOTP (RFC 4226 Appendix D)', () => {
  it('matches the published values', () => {
    const expected = [
      '755224',
      '287082',
      '359152',
      '969429',
      '338314',
      '254676',
      '287922',
      '162583',
      '399871',
      '520489',
    ];
    expected.forEach((code, counter) =>
      expect(hotp(RFC_SECRET, counter)).toBe(code),
    );
  });
});

describe('TOTP (RFC 6238 Appendix B, SHA-1)', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ])('at %i s gives %s', (seconds, code) => {
    expect(totp(RFC_SECRET, seconds * 1000, 8)).toBe(code);
    expect(totp(RFC_SECRET, seconds * 1000)).toBe(code.slice(2));
  });
});

describe('verifyTotp', () => {
  const now = 1_700_000_000_000;
  const step = timeStep(now);

  it('accepts the current code and one step of clock drift either way', () => {
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, now), { nowMs: now })).toBe(
      step,
    );
    expect(
      verifyTotp(RFC_SECRET, totp(RFC_SECRET, now - 30_000), { nowMs: now }),
    ).toBe(step - 1);
    expect(
      verifyTotp(RFC_SECRET, totp(RFC_SECRET, now + 30_000), { nowMs: now }),
    ).toBe(step + 1);
  });

  it('rejects codes outside the window, malformed codes and a wrong secret', () => {
    expect(
      verifyTotp(RFC_SECRET, totp(RFC_SECRET, now - 90_000), { nowMs: now }),
    ).toBeNull();
    expect(verifyTotp(RFC_SECRET, '12345', { nowMs: now })).toBeNull();
    expect(verifyTotp(RFC_SECRET, 'abcdef', { nowMs: now })).toBeNull();
    const other = Buffer.from('another-secret-value');
    expect(verifyTotp(other, totp(RFC_SECRET, now), { nowMs: now })).toBeNull();
  });

  it('never accepts a step at or before the last used one (replay)', () => {
    const code = totp(RFC_SECRET, now);
    expect(
      verifyTotp(RFC_SECRET, code, { nowMs: now, afterStep: step }),
    ).toBeNull();
    expect(
      verifyTotp(RFC_SECRET, code, { nowMs: now, afterStep: step - 1 }),
    ).toBe(step);
  });
});

describe('otpauthUrl', () => {
  it('builds the Key Uri Format with an encoded label and issuer', () => {
    expect(
      otpauthUrl({
        issuer: 'Acme Billing',
        account: 'jane@example.com',
        secret: 'JBSWY3DPEHPK3PXP',
      }),
    ).toBe(
      'otpauth://totp/Acme%20Billing:jane%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Acme%20Billing&algorithm=SHA1&digits=6&period=30',
    );
  });
});

describe('recovery codes', () => {
  it('are xxxxx-xxxxx without look-alike characters, and unique', () => {
    const codes = new Set(
      Array.from({ length: 200 }, () => generateRecoveryCode()),
    );
    expect(codes.size).toBe(200);
    for (const code of codes) {
      expect(code).toMatch(/^[a-hjkmnp-z2-9]{5}-[a-hjkmnp-z2-9]{5}$/);
    }
  });

  it('are normalised so users can type them loosely', () => {
    expect(normalizeRecoveryCode(' ABCDE-fghjk ')).toBe('abcdefghjk');
    expect(looksLikeRecoveryCode('abcde fghjk')).toBe(true);
    expect(looksLikeRecoveryCode('123456')).toBe(false);
  });
});
