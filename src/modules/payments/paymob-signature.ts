import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Paymob signs every transaction callback with an HMAC-SHA512 over a fixed list of
 * fields, concatenated in this exact order. The order is not alphabetical and is not
 * the field order in the payload, so it is written out once here and never derived.
 *
 * Docs: https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac
 */
export const TRANSACTION_HMAC_FIELDS = [
  'amount_cents',
  'created_at',
  'currency',
  'error_occured',
  'has_parent_transaction',
  'id',
  'integration_id',
  'is_3d_secure',
  'is_auth',
  'is_capture',
  'is_refunded',
  'is_standalone_payment',
  'is_voided',
  'order.id',
  'owner',
  'pending',
  'source_data.pan',
  'source_data.sub_type',
  'source_data.type',
  'success',
] as const;

export type JsonObject = Record<string, unknown>;

function readPath(source: JsonObject, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => {
    if (value && typeof value === 'object') return (value as JsonObject)[key];
    return undefined;
  }, source);
}

/**
 * Paymob's string form for one field: booleans become "true"/"false", numbers their
 * plain decimal form, and a field missing from the callback contributes an empty
 * string. Values are never reformatted, because `created_at` carries microseconds
 * that a Date round-trip would drop.
 */
export function hmacValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

/** The exact string Paymob hashes. Exported so a test can pin it to their example. */
export function hmacConcatenation(transaction: JsonObject): string {
  return TRANSACTION_HMAC_FIELDS.map((path) =>
    hmacValue(readPath(transaction, path)),
  ).join('');
}

export function transactionHmac(
  transaction: JsonObject,
  secret: string,
): string {
  return createHmac('sha512', secret)
    .update(hmacConcatenation(transaction), 'utf8')
    .digest('hex');
}

/**
 * Constant-time comparison of the `hmac` query parameter against the payload.
 * A missing, empty or wrong-length signature is a mismatch, never an exception.
 */
export function verifyTransactionHmac(
  transaction: JsonObject,
  received: string | undefined,
  secret: string,
): boolean {
  if (!received || !secret) return false;
  const expected = Buffer.from(transactionHmac(transaction, secret), 'utf8');
  const actual = Buffer.from(received.trim().toLowerCase(), 'utf8');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
