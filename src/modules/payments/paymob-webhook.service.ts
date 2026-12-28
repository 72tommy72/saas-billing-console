import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, WebhookEvent, WebhookEventStatus } from '@prisma/client';
import * as Sentry from '@sentry/nestjs';
import { errorMessage, isUniqueViolation } from '../../common/errors';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import {
  decodeReference,
  PaymobCheckoutService,
} from './paymob-checkout.service';
import { verifyTransactionHmac } from './paymob-signature';
import { PaymobSettings } from './paymob.settings';

export interface PaymobAck {
  received: true;
  duplicate?: true;
}

type JsonObject = Record<string, unknown>;

/** Event ids in WebhookEvent carry their provider, so a retry knows where to go. */
export const PAYMOB_EVENT_PREFIX = 'paymob:';
const PROCESSED_TYPE = 'paymob.transaction.processed';

/**
 * Paymob callback pipeline, the same shape as the Stripe one:
 *   1. verify the HMAC over the raw body against the configured secret;
 *   2. claim the transaction id in WebhookEvent, so a redelivery is acknowledged once;
 *   3. apply the payment and mark the event in one transaction;
 *   4. answer 500 on failure so Paymob retries.
 * The redirect the browser comes back with is never trusted for state.
 */
@Injectable()
export class PaymobWebhookService {
  private readonly logger = new Logger(PaymobWebhookService.name);
  private readonly staleLockMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: PaymobSettings,
    private readonly checkout: PaymobCheckoutService,
    config: ConfigService<EnvVars, true>,
  ) {
    this.staleLockMs =
      config.get('WEBHOOK_STALE_LOCK_MINUTES', { infer: true }) * 60_000;
  }

  async receive(
    rawBody: Buffer | undefined,
    hmac: string | undefined,
  ): Promise<PaymobAck> {
    if (!rawBody?.length) {
      throw new BadRequestException({
        code: 'WEBHOOK_EMPTY_BODY',
        message: 'Empty request body',
      });
    }
    if (!this.settings.configured) {
      throw new ServiceUnavailableException({
        code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
        message: 'Paymob callbacks arrived but Paymob is not configured',
      });
    }
    if (!hmac) {
      throw new BadRequestException({
        code: 'WEBHOOK_SIGNATURE_MISSING',
        message: 'Missing hmac query parameter',
      });
    }

    const body = this.parse(rawBody);
    const transaction = body.obj as JsonObject | undefined;
    if (!transaction || typeof transaction !== 'object') {
      throw new BadRequestException({
        code: 'WEBHOOK_INVALID_BODY',
        message: 'Callback does not contain a transaction object',
      });
    }
    if (
      !verifyTransactionHmac(
        transaction,
        hmac,
        this.settings.hmacSecret as string,
      )
    ) {
      this.logger.warn({
        msg: 'paymob callback HMAC verification failed',
        transactionId: String(transaction.id),
      });
      throw new BadRequestException({
        code: 'WEBHOOK_SIGNATURE_INVALID',
        message: 'Invalid Paymob HMAC',
      });
    }

    const eventId = `${PAYMOB_EVENT_PREFIX}${String(transaction.id)}`;
    const claim = await this.claim(eventId, body, transaction);
    if (claim === 'done') {
      this.logger.log({
        msg: 'paymob callback duplicate ignored',
        eventId,
      });
      return { received: true, duplicate: true };
    }
    if (claim === 'in_progress') {
      throw new ConflictException({
        code: 'WEBHOOK_EVENT_IN_PROGRESS',
        message: 'This callback is currently being processed; retry later',
      });
    }
    await this.process(claim.id, transaction, body);
    return { received: true };
  }

  /** Admin retry from the webhook console; only FAILED or stale PENDING events. */
  async retry(id: string): Promise<WebhookEvent> {
    const record = await this.prisma.webhookEvent.findUnique({ where: { id } });
    if (!record) {
      throw new NotFoundException({
        code: 'WEBHOOK_EVENT_NOT_FOUND',
        message: 'Webhook event not found',
      });
    }
    const { count } = await this.prisma.webhookEvent.updateMany({
      where: { id, OR: this.reclaimableConditions() },
      data: {
        status: WebhookEventStatus.PENDING,
        attempts: { increment: 1 },
        lastError: null,
      },
    });
    if (count !== 1) {
      throw new ConflictException({
        code: 'WEBHOOK_EVENT_NOT_RETRYABLE',
        message: `Only FAILED or stuck PENDING events can be retried (current status: ${record.status})`,
      });
    }
    const payload = (record.payload ?? {}) as JsonObject;
    const transaction = payload.obj as JsonObject | undefined;
    if (!transaction) {
      await this.prisma.webhookEvent.update({
        where: { id },
        data: {
          status: WebhookEventStatus.FAILED,
          lastError: 'Stored payload has no transaction object',
        },
      });
      return this.prisma.webhookEvent.findUniqueOrThrow({ where: { id } });
    }
    try {
      await this.process(id, transaction, payload);
    } catch {
      // The failure is stored on the record, which is returned below.
    }
    return this.prisma.webhookEvent.findUniqueOrThrow({ where: { id } });
  }

  private parse(rawBody: Buffer): JsonObject {
    try {
      const parsed: unknown = JSON.parse(rawBody.toString('utf8'));
      if (!parsed || typeof parsed !== 'object')
        throw new Error('not an object');
      return parsed as JsonObject;
    } catch {
      throw new BadRequestException({
        code: 'WEBHOOK_INVALID_BODY',
        message: 'Callback body is not valid JSON',
      });
    }
  }

  private reclaimableConditions(): Prisma.WebhookEventWhereInput[] {
    return [
      { status: WebhookEventStatus.FAILED },
      {
        status: WebhookEventStatus.PENDING,
        updatedAt: { lt: new Date(Date.now() - this.staleLockMs) },
      },
    ];
  }

  private async claim(
    eventId: string,
    body: JsonObject,
    transaction: JsonObject,
  ): Promise<{ id: string } | 'done' | 'in_progress'> {
    try {
      const record = await this.prisma.webhookEvent.create({
        data: {
          stripeEventId: eventId,
          type: PROCESSED_TYPE,
          status: WebhookEventStatus.PENDING,
          payload: body as Prisma.InputJsonObject,
          eventCreatedAt: this.eventTime(transaction),
        },
        select: { id: true },
      });
      return { id: record.id };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }

    const { count } = await this.prisma.webhookEvent.updateMany({
      where: { stripeEventId: eventId, OR: this.reclaimableConditions() },
      data: {
        status: WebhookEventStatus.PENDING,
        attempts: { increment: 1 },
        lastError: null,
      },
    });
    const record = await this.prisma.webhookEvent.findUniqueOrThrow({
      where: { stripeEventId: eventId },
      select: { id: true, status: true },
    });
    if (count === 1) return { id: record.id };
    return record.status === WebhookEventStatus.PENDING
      ? 'in_progress'
      : 'done';
  }

  private async process(
    recordId: string,
    transaction: JsonObject,
    body: JsonObject,
  ): Promise<void> {
    try {
      const outcome = await this.prisma.$transaction(
        async (tx) => {
          const reference = decodeReference(this.referenceOf(transaction));
          const paid =
            transaction.success === true &&
            transaction.pending === false &&
            transaction.error_occured !== true;
          const result =
            paid && reference
              ? await this.checkout.apply(tx, transaction, reference)
              : {
                  outcome: 'ignored' as const,
                  notes: paid
                    ? 'callback carried no recognisable checkout reference'
                    : `transaction not completed (success=${String(transaction.success)}, pending=${String(transaction.pending)}, error=${String(transaction.error_occured)})`,
                };
          await tx.webhookEvent.update({
            where: { id: recordId },
            data: {
              status:
                result.outcome === 'activated'
                  ? WebhookEventStatus.PROCESSED
                  : WebhookEventStatus.IGNORED,
              notes: result.notes.slice(0, 1000),
              lastError: null,
              processedAt: new Date(),
            },
          });
          return result;
        },
        { timeout: 45_000 },
      );
      this.logger.log({
        msg: 'paymob callback processed',
        transactionId: String(transaction.id),
        outcome: outcome.outcome,
        notes: outcome.notes,
      });
      if (outcome.outcome === 'ignored' && outcome.notes.includes('already'))
        this.logger.warn({
          msg: 'paymob callback needs an operator',
          transactionId: String(transaction.id),
          notes: outcome.notes,
        });
    } catch (error) {
      const message = errorMessage(error).slice(0, 2000);
      await this.prisma.webhookEvent.update({
        where: { id: recordId },
        data: { status: WebhookEventStatus.FAILED, lastError: message },
      });
      this.logger.error({
        msg: 'paymob callback processing failed',
        transactionId: String(transaction.id),
        error: message,
      });
      Sentry.captureException(error, {
        tags: { provider: 'paymob' },
        extra: { eventRecordId: recordId, body },
      });
      throw new InternalServerErrorException({
        code: 'WEBHOOK_PROCESSING_FAILED',
        message: 'Webhook processing failed; Paymob will retry',
      });
    }
  }

  /** Where our correlation id can appear in a transaction callback. */
  private referenceOf(transaction: JsonObject): unknown {
    const order = transaction.order as JsonObject | undefined;
    const claims = transaction.payment_key_claims as JsonObject | undefined;
    const extra = claims?.extra as JsonObject | undefined;
    return (
      order?.merchant_order_id ??
      transaction.special_reference ??
      extra?.merchant_order_id ??
      (transaction.data as JsonObject | undefined)?.merchant_order_id
    );
  }

  private eventTime(transaction: JsonObject): Date {
    const raw = transaction.created_at;
    const created = new Date(typeof raw === 'string' ? raw : '');
    return Number.isNaN(created.getTime()) ? new Date() : created;
  }
}
