import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { errorMessage } from '../errors';

/**
 * Fire-and-forget work that must not delay (or leak information through) the HTTP
 * response, such as sending an email. Failures are logged and reported, never thrown.
 *
 * Pending tasks are awaited on shutdown. This module is deliberately NOT global, so
 * Nest destroys it before the global PrismaModule closes the database connection.
 */
@Injectable()
export class BackgroundTasks implements OnModuleDestroy {
  private readonly logger = new Logger(BackgroundTasks.name);
  private readonly pending = new Set<Promise<void>>();

  run(name: string, task: () => Promise<unknown>): void {
    const promise = (async () => {
      try {
        await task();
      } catch (error) {
        this.logger.error({
          msg: 'background task failed',
          task: name,
          error: errorMessage(error),
        });
        Sentry.captureException(error, { tags: { backgroundTask: name } });
      }
    })();
    this.pending.add(promise);
    void promise.finally(() => this.pending.delete(promise));
  }

  /** Resolves once every task started so far (and any they started) has finished. */
  async drain(): Promise<void> {
    while (this.pending.size > 0) {
      await Promise.allSettled([...this.pending]);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.drain();
  }
}
