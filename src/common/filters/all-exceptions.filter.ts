import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as Sentry from '@sentry/nestjs';
import type { Response } from 'express';
import type { AppRequest } from '../app-request';
import { uniqueViolationFields } from '../errors';
import { currentRequestId } from '../request-context';

export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string | string[];
  code?: string;
  details?: unknown;
  requestId?: string;
  path: string;
  timestamp: string;
}

interface Mapped {
  status: number;
  message: string | string[];
  code?: string;
  details?: unknown;
}

/**
 * One consistent error envelope for every failure. Known Prisma errors are mapped to
 * meaningful HTTP statuses (P2002 -> 409, P2025 -> 404, P2003 -> 409); everything
 * unexpected becomes a generic 500 that is logged with its stack and reported to Sentry.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<AppRequest>();
    const mapped = this.map(exception);
    const requestId = currentRequestId() ?? request.requestId;

    if (mapped.status >= 500) {
      this.logger.error(
        {
          msg: 'unhandled error',
          requestId,
          method: request.method,
          path: request.originalUrl?.split('?')[0],
          error: exception instanceof Error ? exception.message : exception,
        },
        exception instanceof Error ? exception.stack : undefined,
      );
      Sentry.captureException(exception);
    }

    const body: ErrorResponseBody = {
      statusCode: mapped.status,
      error: statusText(mapped.status),
      message: mapped.message,
      ...(mapped.code ? { code: mapped.code } : {}),
      ...(mapped.details !== undefined ? { details: mapped.details } : {}),
      requestId,
      path: request.originalUrl?.split('?')[0] ?? '',
      timestamp: new Date().toISOString(),
    };
    response.status(mapped.status).json(body);
  }

  private map(exception: unknown): Mapped {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') return { status, message: res };
      const obj = res as {
        message?: string | string[];
        code?: unknown;
        details?: unknown;
      };
      return {
        status,
        message: obj.message ?? exception.message,
        code: typeof obj.code === 'string' ? obj.code : undefined,
        details: obj.details,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002': {
          const fields = uniqueViolationFields(exception);
          return {
            status: HttpStatus.CONFLICT,
            code: 'UNIQUE_CONSTRAINT_VIOLATION',
            message: fields.length
              ? `A record with this ${fields.join(', ')} already exists`
              : 'A record with these values already exists',
            details: { fields },
          };
        }
        case 'P2025':
          return {
            status: HttpStatus.NOT_FOUND,
            code: 'NOT_FOUND',
            message: 'Resource not found',
          };
        case 'P2003':
          return {
            status: HttpStatus.CONFLICT,
            code: 'RELATED_RECORD_CONSTRAINT',
            message: 'The operation conflicts with related records',
          };
      }
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      code: 'INTERNAL_ERROR',
    };
  }
}

function statusText(status: number): string {
  const name = HttpStatus[status];
  if (!name) return 'Error';
  return name
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
