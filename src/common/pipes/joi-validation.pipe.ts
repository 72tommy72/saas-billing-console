import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import type { Schema, ValidationError } from 'joi';

export type JoiSchemas = Partial<Record<'body' | 'query' | 'param', Schema>>;

export interface ValidationErrorDetail {
  path: string;
  message: string;
}

/**
 * Validates a request part against its Joi schema and returns the *validated* value,
 * so Joi conversions (numbers, dates, lowercase emails) and defaults are applied.
 * Error responses list paths and messages only; submitted values are never echoed.
 */
@Injectable()
export class JoiValidationPipe implements PipeTransform {
  constructor(private readonly schemas: JoiSchemas) {}

  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    const schema = this.schemas[metadata.type as keyof JoiSchemas];
    if (!schema) return value;

    const { error, value: validated } = schema.validate(value ?? {}, {
      abortEarly: false,
      convert: true,
      errors: { wrap: { label: false } },
    }) as { error?: ValidationError; value: unknown };
    if (error) {
      const details: ValidationErrorDetail[] = error.details.map((d) => ({
        path: d.path.join('.'),
        message: d.message,
      }));
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details,
      });
    }
    return validated;
  }
}
