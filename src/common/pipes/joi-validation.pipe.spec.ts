import { BadRequestException } from '@nestjs/common';
import * as Joi from 'joi';
import { JoiValidationPipe } from './joi-validation.pipe';

describe('JoiValidationPipe', () => {
  const pipe = new JoiValidationPipe({
    body: Joi.object({
      email: Joi.string()
        .lowercase()
        .email({ tlds: { allow: false } })
        .required(),
      password: Joi.string().min(8).required(),
      role: Joi.string().valid('ADMIN', 'USER').default('USER'),
      limit: Joi.number().integer(),
    }),
  });

  it('returns the validated value: conversions and defaults are applied', () => {
    const out = pipe.transform(
      { email: 'Mixed@Case.TEST', password: 'longenough', limit: '5' },
      { type: 'body' },
    );
    expect(out).toEqual({
      email: 'mixed@case.test',
      password: 'longenough',
      role: 'USER',
      limit: 5,
    });
  });

  it('lists every error by path and never echoes submitted values', () => {
    try {
      pipe.transform(
        { email: 'nope', password: 'short', extra: 'x' },
        { type: 'body' },
      );
      fail('expected a validation error');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const body = (error as BadRequestException).getResponse() as any;
      expect(body.code).toBe('VALIDATION_ERROR');
      expect(body.details.map((d: any) => d.path).sort()).toEqual([
        'email',
        'extra',
        'password',
      ]);
      expect(JSON.stringify(body)).not.toContain('short');
    }
  });

  it('passes through request parts it has no schema for', () => {
    expect(pipe.transform('raw', { type: 'query' })).toBe('raw');
  });

  it('validates a missing body as an empty object (required fields reported)', () => {
    expect(() => pipe.transform(undefined, { type: 'body' })).toThrow(
      BadRequestException,
    );
  });
});
