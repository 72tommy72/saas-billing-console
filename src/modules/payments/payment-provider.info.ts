import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvVars } from '../../config/env.validation';
import { PaymobSettings } from './paymob.settings';

export type PaymentProviderName = 'stripe' | 'paymob';
export type ProviderMode = 'test' | 'live' | 'unknown';

export interface PaymentProviderView {
  provider: PaymentProviderName;
  mode: ProviderMode;
  configured: boolean;
  currency: string | null;
  /** One sentence the console shows verbatim, so nobody mistakes a test for a sale. */
  note: string;
}

/**
 * Which provider takes card payments, resolved once from PAYMENT_PROVIDER.
 *
 * Stripe is the original integration and owns subscriptions, the customer portal and
 * invoice projections. Paymob is what a merchant in Egypt can actually open an account
 * with, so in that mode it drives the checkout redirect and its verified callback.
 */
@Injectable()
export class PaymentProviderInfo {
  readonly provider: PaymentProviderName;
  readonly stripeConfigured: boolean;
  readonly stripeMode: ProviderMode;

  constructor(
    config: ConfigService<EnvVars, true>,
    private readonly paymob: PaymobSettings,
  ) {
    this.provider = config.get('PAYMENT_PROVIDER', { infer: true });
    const key = config.get('STRIPE_SECRET_KEY', { infer: true }) ?? '';
    this.stripeConfigured = key.length > 0;
    this.stripeMode = key.includes('_test_')
      ? 'test'
      : key.includes('_live_')
        ? 'live'
        : 'unknown';
  }

  get usesStripe(): boolean {
    return this.provider === 'stripe';
  }

  get usesPaymob(): boolean {
    return this.provider === 'paymob';
  }

  describe(): PaymentProviderView {
    if (this.usesPaymob) {
      const mode = this.paymob.mode === 'unknown' ? 'test' : this.paymob.mode;
      return {
        provider: 'paymob',
        mode,
        configured: this.paymob.configured,
        currency: this.paymob.currency?.toUpperCase() ?? null,
        note: !this.paymob.configured
          ? 'Paymob is selected but its keys are missing, so checkout cannot start.'
          : mode === 'live'
            ? 'Paymob live keys: a card payment here moves real money.'
            : 'Paymob test mode: use Paymob test cards. No money moves and no real card is charged.',
      };
    }
    return {
      provider: 'stripe',
      mode: this.stripeMode,
      configured: this.stripeConfigured,
      currency: null,
      note: !this.stripeConfigured
        ? 'Stripe is selected but STRIPE_SECRET_KEY is missing, so checkout cannot start.'
        : this.stripeMode === 'live'
          ? 'Stripe live keys: a card payment here moves real money.'
          : 'Stripe test mode: use Stripe test cards. No money moves.',
    };
  }
}
