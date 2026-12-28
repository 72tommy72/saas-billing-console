import { createHash, randomBytes } from 'node:crypto';

/** Hex SHA-256. Used to store bearer secrets (refresh tokens, emailed links) as hashes. */
export const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

/** URL-safe random token with `bytes` bytes of entropy. */
export const randomToken = (bytes = 32): string =>
  randomBytes(bytes).toString('base64url');

/** `jane.doe@example.com` -> `j***@example.com`, for logs. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  return `${email[0]}***${email.slice(at)}`;
}
