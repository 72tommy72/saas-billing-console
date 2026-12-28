import { Prisma } from '@prisma/client';

/** A Stripe object that cannot be mapped to a local tenant or plan. */
export class UnresolvableStripeObjectError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnresolvableStripeObjectError';
  }
}

export function isPrismaError(
  error: unknown,
  code: string,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

export const isUniqueViolation = (error: unknown) =>
  isPrismaError(error, 'P2002');

export const isRecordNotFound = (error: unknown) =>
  isPrismaError(error, 'P2025');

/** Fields involved in a unique-constraint violation (engine and driver-adapter formats). */
export function uniqueViolationFields(
  error: Prisma.PrismaClientKnownRequestError,
): string[] {
  const meta = (error.meta ?? {}) as {
    target?: unknown;
    driverAdapterError?: { cause?: { constraint?: { fields?: unknown } } };
  };
  const target = meta.target;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === 'string') return [target];
  const fields = meta.driverAdapterError?.cause?.constraint?.fields;
  if (Array.isArray(fields)) return fields.map(String);
  return [];
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
