import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

const VERSION = 'v1';

function deriveKey(masterSecret: string, purpose: string): Buffer {
  return Buffer.from(
    hkdfSync('sha256', masterSecret, 'saas-billing/secret-box', purpose, 32),
  );
}

/**
 * Authenticated encryption (AES-256-GCM) for small secrets stored in the database.
 * The key is derived from a configured master secret with HKDF, separately for each
 * purpose, so one master secret can protect several kinds of data independently.
 *
 * Format: `v1.<iv>.<tag>.<ciphertext>` (base64url parts). Tampering makes `open` throw.
 */
export class SecretBox {
  private readonly key: Buffer;

  constructor(masterSecret: string, purpose: string) {
    this.key = deriveKey(masterSecret, purpose);
  }

  seal(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return [VERSION, iv, tag, ciphertext]
      .map((part) =>
        typeof part === 'string' ? part : part.toString('base64url'),
      )
      .join('.');
  }

  open(sealed: string): string {
    const [version, iv, tag, ciphertext] = sealed.split('.');
    if (version !== VERSION || !iv || !tag || ciphertext === undefined) {
      throw new Error('Unrecognised sealed value');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
}

/**
 * Keyed hash (HMAC-SHA256) for low-entropy one-time values such as recovery codes: a
 * database leak alone is not enough to brute-force them.
 */
export class KeyedHasher {
  private readonly key: Buffer;

  constructor(masterSecret: string, purpose: string) {
    this.key = deriveKey(masterSecret, purpose);
  }

  hash(value: string): string {
    return createHmac('sha256', this.key).update(value).digest('hex');
  }
}
