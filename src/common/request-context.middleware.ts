import { Logger } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { randomUUID } from 'node:crypto';
import type { AppRequest } from './app-request';
import { requestContext, RequestContextStore } from './request-context';

const INCOMING_ID = /^[A-Za-z0-9_-]{8,128}$/;
const QUIET_PATHS = new Set(['/health']);

/**
 * Assigns a request id (honouring a well-formed incoming `x-request-id`), exposes it
 * in the response headers, runs the rest of the request inside the request context,
 * and writes one structured access-log line per request. Bodies are never logged.
 */
export function requestContextMiddleware() {
  const logger = new Logger('HTTP');
  return (req: AppRequest, res: Response, next: NextFunction) => {
    const incoming = req.header('x-request-id');
    const requestId =
      incoming && INCOMING_ID.test(incoming) ? incoming : randomUUID();
    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);

    const store: RequestContextStore = { requestId };
    const startedAt = process.hrtime.bigint();
    const path = req.originalUrl.split('?')[0];

    res.on('finish', () => {
      const entry = {
        msg: 'request completed',
        requestId,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: Number(process.hrtime.bigint() - startedAt) / 1e6,
        userId: store.userId,
        companyId: store.companyId,
      };
      if (QUIET_PATHS.has(path)) logger.debug(entry);
      else logger.log(entry);
    });

    requestContext.run(store, () => next());
  };
}
