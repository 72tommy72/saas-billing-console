import { maskEmail, randomToken, sha256 } from './crypto';
import { KeyedHasher, SecretBox } from './secret-box';

describe('SecretBox', () => {
  const box = new SecretBox('m'.repeat(40), 'test-purpose');

  it('round-trips and uses a fresh IV every time', () => {
    const a = box.seal('JBSWY3DPEHPK3PXP');
    const b = box.seal('JBSWY3DPEHPK3PXP');
    expect(a).not.toBe(b);
    expect(a.startsWith('v1.')).toBe(true);
    expect(a).not.toContain('JBSWY3DPEHPK3PXP');
    expect(box.open(a)).toBe('JBSWY3DPEHPK3PXP');
    expect(box.open(b)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('detects tampering', () => {
    const sealed = box.seal('secret');
    const [version, iv, tag, ciphertext] = sealed.split('.');
    const flipped = Buffer.from(ciphertext, 'base64url');
    flipped[0] ^= 1;
    expect(() =>
      box.open([version, iv, tag, flipped.toString('base64url')].join('.')),
    ).toThrow();
    expect(() => box.open('not-sealed')).toThrow('Unrecognised sealed value');
  });

  it('cannot be opened with another master key or purpose', () => {
    const sealed = box.seal('secret');
    expect(() =>
      new SecretBox('n'.repeat(40), 'test-purpose').open(sealed),
    ).toThrow();
    expect(() =>
      new SecretBox('m'.repeat(40), 'other-purpose').open(sealed),
    ).toThrow();
  });
});

describe('KeyedHasher', () => {
  it('is deterministic per key and purpose, and differs from a plain hash', () => {
    const a = new KeyedHasher('m'.repeat(40), 'codes');
    expect(a.hash('abcde12345')).toBe(a.hash('abcde12345'));
    expect(a.hash('abcde12345')).not.toBe(sha256('abcde12345'));
    expect(
      new KeyedHasher('n'.repeat(40), 'codes').hash('abcde12345'),
    ).not.toBe(a.hash('abcde12345'));
    expect(
      new KeyedHasher('m'.repeat(40), 'other').hash('abcde12345'),
    ).not.toBe(a.hash('abcde12345'));
  });
});

describe('crypto helpers', () => {
  it('hashes, generates URL-safe tokens and masks emails for logs', () => {
    expect(sha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(maskEmail('jane.doe@example.com')).toBe('j***@example.com');
    expect(maskEmail('broken')).toBe('***');
  });
});
