import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { errorMessage } from '../../common/errors';
import { PaymobSettings } from './paymob.settings';

export interface PaymobBillingData {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  street: string;
  building: string;
  floor: string;
  apartment: string;
  city: string;
  state: string;
  country: string;
}

export interface PaymobIntentionInput {
  /** Amount in the currency's minor unit, computed on the server from the plan. */
  amount: number;
  /** ISO-4217 code in upper case, e.g. EGP. */
  currency: string;
  items: {
    name: string;
    amount: number;
    description?: string;
    quantity: number;
  }[];
  billingData: PaymobBillingData;
  /** Our own correlation id, echoed back on the callback as order.merchant_order_id. */
  specialReference: string;
  notificationUrl: string;
  redirectionUrl: string;
  extras?: Record<string, string>;
}

export interface PaymobIntention {
  id: string;
  clientSecret: string;
  orderId: number | null;
}

/**
 * The only place that talks to Paymob over HTTP. Everything else depends on this
 * adapter, so the rest of the codebase never sees Paymob's payload shapes and tests
 * can stub a single seam.
 */
@Injectable()
export class PaymobClient {
  private readonly logger = new Logger(PaymobClient.name);

  constructor(private readonly settings: PaymobSettings) {}

  /** Creates an intention and returns the client secret the checkout page needs. */
  async createIntention(input: PaymobIntentionInput): Promise<PaymobIntention> {
    const payload = {
      amount: input.amount,
      currency: input.currency,
      payment_methods: this.settings.integrationIds,
      items: input.items,
      billing_data: {
        first_name: input.billingData.firstName,
        last_name: input.billingData.lastName,
        email: input.billingData.email,
        phone_number: input.billingData.phoneNumber,
        street: input.billingData.street,
        building: input.billingData.building,
        floor: input.billingData.floor,
        apartment: input.billingData.apartment,
        city: input.billingData.city,
        state: input.billingData.state,
        country: input.billingData.country,
      },
      special_reference: input.specialReference,
      notification_url: input.notificationUrl,
      redirection_url: input.redirectionUrl,
      ...(input.extras ? { extras: input.extras } : {}),
    };

    const response = await this.post('/v1/intention/', payload);
    const body = (await this.readJson(response)) as {
      id?: unknown;
      client_secret?: unknown;
      intention_order_id?: unknown;
    };
    if (typeof body.id !== 'string' || typeof body.client_secret !== 'string') {
      this.logger.error({
        msg: 'paymob intention response missing fields',
        status: response.status,
      });
      throw new BadGatewayException({
        code: 'PAYMENT_PROVIDER_ERROR',
        message: 'Paymob did not return a checkout reference',
      });
    }
    return {
      id: body.id,
      clientSecret: body.client_secret,
      orderId:
        typeof body.intention_order_id === 'number'
          ? body.intention_order_id
          : null,
    };
  }

  /** The hosted page the browser is redirected to. Card data never touches us. */
  checkoutUrl(clientSecret: string): string {
    const url = new URL(this.settings.checkoutBase);
    url.searchParams.set('publicKey', this.settings.publicKey as string);
    url.searchParams.set('clientSecret', clientSecret);
    return url.toString();
  }

  private async post(path: string, payload: unknown): Promise<Response> {
    if (!this.settings.configured) {
      throw new ServiceUnavailableException({
        code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
        message:
          'Paymob keys are not configured. Set PAYMOB_SECRET_KEY, PAYMOB_PUBLIC_KEY, PAYMOB_HMAC_SECRET and PAYMOB_INTEGRATION_IDS.',
      });
    }
    const url = `${this.settings.apiBase}${path}`;
    try {
      return await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Token ${this.settings.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      this.logger.error({
        msg: 'paymob request failed',
        path,
        error: errorMessage(error),
      });
      throw new ServiceUnavailableException({
        code: 'PAYMENT_PROVIDER_UNAVAILABLE',
        message: 'Paymob is unreachable right now; try again shortly',
      });
    }
  }

  /** Maps a non-2xx response onto our own error codes, keeping Paymob's reason. */
  private async readJson(response: Response): Promise<unknown> {
    const text = await response.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (response.ok) return body ?? {};

    const detail = providerDetail(body) ?? text.slice(0, 300);
    this.logger.error({
      msg: 'paymob rejected the request',
      status: response.status,
      detail,
    });
    if (response.status === 401 || response.status === 403) {
      throw new BadGatewayException({
        code: 'PAYMENT_PROVIDER_REJECTED',
        message: `Paymob rejected the configured credentials: ${detail}`,
      });
    }
    // Paymob answers an unknown Integration ID with 404, which is a configuration
    // mistake on our side, not an outage.
    if (
      response.status === 400 ||
      response.status === 404 ||
      response.status === 422
    ) {
      throw new BadRequestException({
        code: 'PAYMENT_PROVIDER_REJECTED',
        message: `Paymob rejected the payment request: ${detail}`,
      });
    }
    throw new ServiceUnavailableException({
      code: 'PAYMENT_PROVIDER_UNAVAILABLE',
      message: 'Paymob is temporarily unavailable; try again shortly',
    });
  }
}

/** Pulls a readable reason out of Paymob's error body, whatever its shape. */
function providerDetail(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  if (typeof record.detail === 'string') return record.detail;
  if (typeof record.message === 'string') return record.message;
  if (record.detail && typeof record.detail === 'object') {
    return JSON.stringify(record.detail).slice(0, 300);
  }
  return null;
}
