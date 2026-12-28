import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvVars } from '../../config/env.validation';

/**
 * Paymob credentials and regional endpoints, resolved once at boot.
 *
 * Test and live share the same regional API base; the mode is decided entirely by
 * which keys and Integration IDs are configured, so nothing here says "test" or
 * "live" except the key prefixes themselves.
 */
@Injectable()
export class PaymobSettings {
  /** API origin, no trailing slash, e.g. https://accept.paymob.com */
  readonly apiBase: string;
  /** Hosted checkout origin, e.g. https://eg.checkout.paymob.com/ */
  readonly checkoutBase: string;
  readonly secretKey: string | null;
  readonly publicKey: string | null;
  readonly hmacSecret: string | null;
  readonly integrationIds: number[];
  /** ISO-4217 code of the currency this merchant account charges in. */
  readonly currency: string | null;

  constructor(config: ConfigService<EnvVars, true>) {
    this.apiBase = config
      .get('PAYMOB_API_BASE', { infer: true })
      .replace(/\/+$/, '');
    this.checkoutBase = config.get('PAYMOB_CHECKOUT_BASE', { infer: true });
    this.secretKey = emptyToNull(
      config.get('PAYMOB_SECRET_KEY', { infer: true }),
    );
    this.publicKey = emptyToNull(
      config.get('PAYMOB_PUBLIC_KEY', { infer: true }),
    );
    this.hmacSecret = emptyToNull(
      config.get('PAYMOB_HMAC_SECRET', { infer: true }),
    );
    this.currency =
      emptyToNull(
        config.get('PAYMOB_CURRENCY', { infer: true }),
      )?.toLowerCase() ?? null;
    this.integrationIds = (
      config.get('PAYMOB_INTEGRATION_IDS', { infer: true }) ?? ''
    )
      .split(',')
      .map((id) => Number(id.trim()))
      .filter((id) => Number.isInteger(id) && id > 0);
  }

  /** True only when a checkout can actually be created and verified. */
  get configured(): boolean {
    return Boolean(
      this.secretKey &&
        this.publicKey &&
        this.hmacSecret &&
        this.integrationIds.length > 0,
    );
  }

  /** Paymob key prefixes are the only reliable signal of test versus live mode. */
  get mode(): 'test' | 'live' | 'unknown' {
    if (!this.secretKey) return 'unknown';
    if (this.secretKey.includes('_test_')) return 'test';
    if (this.secretKey.includes('_live_')) return 'live';
    return 'unknown';
  }
}

function emptyToNull(value: string | undefined): string | null {
  return value && value.trim().length > 0 ? value.trim() : null;
}
