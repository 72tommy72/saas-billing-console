import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, WebhookEvent, WebhookEventStatus } from '@prisma/client';
import * as Sentry from '@sentry/nestjs';
import type Stripe from 'stripe';
import { errorMessage, isUniqueViolation } from '../../common/errors';
import type { EnvVars } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import {
  PAYMOB_EVENT_PREFIX,
  PaymobWebhookService,
} from '../payments/paymob-webhook.service';
import { StripeService } from '../stripe/stripe.service';
import { HandlerResult, StripeEventHandlers } from './stripe-event.handlers';

export interface WebhookAck {
  received: true;
  duplicate?: true;
}

/**
 * Stripe webhook pipeline:
 *   1. verify the signature against the raw body;
 *   2. insert the event into WebhookEvent (unique stripeEventId) -> exactly one claimant;
 *   3. fetch anything needed from Stripe, then apply all writes in ONE transaction that
 *      also marks the event PROCESSED/IGNORED;
 *   4. on failure mark it FAILED and answer 500 so Stripe retries (a FAILED event is
 *      re-claimable; a PENDING one is re-claimable once its lock is stale).
 * Duplicate deliveries of an already handled event are acknowledged without effects.
 */
@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);
  private readonly staleLockMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly handlers: StripeEventHandlers,
    private readonly paymob: PaymobWebhookService,
    config: ConfigService<EnvVars, true>,
  ) {
    this.staleLockMs =
      config.get('WEBHOOK_STALE_LOCK_MINUTES', { infer: true }) * 60_000;
  }

  async receive(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<WebhookAck> {
    if (!rawBody?.length) {
      throw new BadRequestException({
        code: 'WEBHOOK_EMPTY_BODY',
        message: 'Empty request body',
      });
    }
    if (!signature) {
      throw new BadRequestException({
        code: 'WEBHOOK_SIGNATURE_MISSING',
        message: 'Missing Stripe-Signature header',
      });
    }

    let event: Stripe.Event;
    try {
      event = this.stripe.constructEvent(rawBody, signature);
    } catch (error) {
      this.logger.warn({
        msg: 'stripe webhook signature verification failed',
        error: errorMessage(error),
      });
      throw new BadRequestException({
        code: 'WEBHOOK_SIGNATURE_INVALID',
        message: 'Invalid Stripe signature',
      });
    }

    const claim = await this.claim(event);
    if (claim === 'done') {
      this.logger.log({
        msg: 'stripe webhook duplicate ignored',
        eventId: event.id,
        type: event.type,
      });
      return { received: true, duplicate: true };
    }
    if (claim === 'in_progress') {
      // Another worker holds the event. Do NOT acknowledge: if that worker dies, only a
      // Stripe retry (after the stale-lock window) can still deliver the event.
      throw new ConflictException({
        code: 'WEBHOOK_EVENT_IN_PROGRESS',
        message: 'This event is currently being processed; retry later',
      });
    }
    await this.process(claim.id, event);
    return { received: true };
  }

  /**
   * Re-processes a stored event (admin action): FAILED events, and PENDING events whose
   * worker died (older than the stale-lock window).
   */
  async retry(id: string): Promise<WebhookEvent> {
    const record = await this.prisma.webhookEvent.findUnique({ where: { id } });
    if (!record) {
      throw new NotFoundException({
        code: 'WEBHOOK_EVENT_NOT_FOUND',
        message: 'Webhook event not found',
      });
    }
    // A Paymob callback is stored in the same table; its retry runs the Paymob
    // pipeline, not the Stripe one.
    if (record.stripeEventId.startsWith(PAYMOB_EVENT_PREFIX))
      return this.paymob.retry(id);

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
    try {
      await this.process(id, record.payload as unknown as Stripe.Event);
    } catch {
      // The failure is stored on the record, which is returned below.
    }
    return this.prisma.webhookEvent.findUniqueOrThrow({ where: { id } });
  }

  /** FAILED events, or PENDING events whose processing lock has gone stale. */
  private reclaimableConditions(): Prisma.WebhookEventWhereInput[] {
    return [
      { status: WebhookEventStatus.FAILED },
      {
        status: WebhookEventStatus.PENDING,
        updatedAt: { lt: new Date(Date.now() - this.staleLockMs) },
      },
    ];
  }

  /**
   * Decides who processes an event:
   *   { id }        -> this caller owns processing
   *   'done'        -> already PROCESSED / IGNORED (safe to acknowledge)
   *   'in_progress' -> another worker holds a fresh lock (must not acknowledge)
   */
  private async claim(
    event: Stripe.Event,
  ): Promise<{ id: string } | 'done' | 'in_progress'> {
    try {
      const record = await this.prisma.webhookEvent.create({
        data: {
          stripeEventId: event.id,
          type: event.type,
          status: WebhookEventStatus.PENDING,
          payload: event as unknown as Prisma.InputJsonObject,
          eventCreatedAt: new Date(event.created * 1000),
        },
        select: { id: true },
      });
      return { id: record.id };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }

    // Seen before: re-claim only if the earlier attempt failed or its lock went stale.
    const { count } = await this.prisma.webhookEvent.updateMany({
      where: { stripeEventId: event.id, OR: this.reclaimableConditions() },
      data: {
        status: WebhookEventStatus.PENDING,
        attempts: { increment: 1 },
        lastError: null,
      },
    });
    const record = await this.prisma.webhookEvent.findUniqueOrThrow({
      where: { stripeEventId: event.id },
      select: { id: true, status: true },
    });
    if (count === 1) return { id: record.id };
    return record.status === WebhookEventStatus.PENDING
      ? 'in_progress'
      : 'done';
  }

  private async process(recordId: string, event: Stripe.Event): Promise<void> {
    try {
      const result = await this.applyWithRetry(recordId, event);
      this.logger.log({
        msg: 'stripe webhook processed',
        eventId: event.id,
        type: event.type,
        status: result.status,
        notes: result.notes,
      });
    } catch (error) {
      const message = errorMessage(error).slice(0, 2000);
      await this.prisma.webhookEvent.update({
        where: { id: recordId },
        data: { status: WebhookEventStatus.FAILED, lastError: message },
      });
      this.logger.error({
        msg: 'stripe webhook processing failed',
        eventId: event.id,
        type: event.type,
        error: message,
      });
      Sentry.captureException(error, {
        tags: { stripeEventType: event.type },
        extra: { eventId: event.id },
      });
      throw new InternalServerErrorException({
        code: 'WEBHOOK_PROCESSING_FAILED',
        message: 'Webhook processing failed; Stripe will retry',
      });
    }
  }

  /**
   * Prepare invoice reads, then apply everything in one
   * transaction. Two different events creating the same object at the same moment
   * lose a unique-key race; the loser is simply re-run once, and now finds the row.
   */
  private async applyWithRetry(
    recordId: string,
    event: Stripe.Event,
  ): Promise<HandlerResult> {
    for (let attempt = 1; ; attempt++) {
      try {
        const prepared = await this.handlers.prepare(event);
        return await this.prisma.$transaction(
          async (tx) => {
            const outcome = await this.handlers.apply(event, prepared, tx);
            await tx.webhookEvent.update({
              where: { id: recordId },
              data: {
                status:
                  outcome.status === 'ignored'
                    ? WebhookEventStatus.IGNORED
                    : WebhookEventStatus.PROCESSED,
                notes: outcome.notes?.slice(0, 1000) ?? null,
                lastError: null,
                processedAt: new Date(),
              },
            });
            return outcome;
          },
          { timeout: 45_000 },
        );
      } catch (error) {
        if (attempt < 2 && isUniqueViolation(error)) continue;
        throw error;
      }
    }
  }
}
