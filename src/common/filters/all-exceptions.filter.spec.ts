import { ArgumentsHost, ForbiddenException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AllExceptionsFilter } from './all-exceptions.filter';

function run(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({
        method: 'GET',
        originalUrl: '/api/v1/things?x=1',
        requestId: 'req-1',
      }),
    }),
  } as unknown as ArgumentsHost;
  new AllExceptionsFilter().catch(exception, host);
  return {
    status: (status.mock.calls[0] as unknown[])[0],
    body: json.mock.calls[0][0],
  };
}

const prismaError = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('boom', {
    code,
    clientVersion: '6.12.0',
    meta,
  });

describe('AllExceptionsFilter', () => {
  beforeAll(() =>
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined),
  );

  it('keeps HttpException status, code and details', () => {
    const { status, body } = run(
      new ForbiddenException({ code: 'X', message: 'no', details: { a: 1 } }),
    );
    expect(status).toBe(403);
    expect(body).toMatchObject({
      statusCode: 403,
      error: 'Forbidden',
      message: 'no',
      code: 'X',
      details: { a: 1 },
      requestId: 'req-1',
      path: '/api/v1/things',
    });
  });

  it('maps unique violations to 409 with the fields (engine format)', () => {
    const { status, body } = run(prismaError('P2002', { target: ['email'] }));
    expect(status).toBe(409);
    expect(body).toMatchObject({
      code: 'UNIQUE_CONSTRAINT_VIOLATION',
      details: { fields: ['email'] },
    });
  });

  it('maps unique violations to 409 with the fields (driver-adapter format)', () => {
    const { body } = run(
      prismaError('P2002', {
        driverAdapterError: { cause: { constraint: { fields: ['name'] } } },
      }),
    );
    expect(body.details.fields).toEqual(['name']);
  });

  it('maps record-not-found to 404 and FK conflicts to 409', () => {
    expect(run(prismaError('P2025')).status).toBe(404);
    expect(run(prismaError('P2003')).status).toBe(409);
  });

  it('hides unexpected errors behind a generic 500', () => {
    const { status, body } = run(new Error('database password is hunter2'));
    expect(status).toBe(500);
    expect(body.message).toBe('Internal server error');
    expect(JSON.stringify(body)).not.toContain('hunter2');
  });
});
