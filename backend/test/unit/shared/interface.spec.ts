import { HttpException } from '@nestjs/common';
import { DomainErrorException } from '../../../src/shared/interface/domain-error.exception';
import { ProblemDetailsFilter } from '../../../src/shared/interface/problem-details.filter';
import { mapDomainError } from '../../../src/shared/interface/problem-details.mapper';
import { unwrapOrThrow } from '../../../src/shared/interface/unwrap';
import { err, ok } from '../../../src/shared/rop/result';

const host = (
  captures: { status?: number; type?: string; body?: unknown },
): Parameters<ProblemDetailsFilter['catch']>[1] =>
  ({
    switchToHttp: () => ({
      getResponse: () => ({
        status: (status: number) => {
          captures.status = status;
          return {
            type: (type: string) => {
              captures.type = type;
              return {
                json: (body: unknown) => {
                  captures.body = body;
                },
              };
            },
          };
        },
      }),
      getRequest: () => ({ originalUrl: '/api/v1/test' }),
    }),
  }) as unknown as Parameters<ProblemDetailsFilter['catch']>[1];

describe('Problem Details interface layer', () => {
  it('maps every domain error to a status and code', () => {
    const error = mapDomainError({ kind: 'InsufficientStockAtApproval', detail: 'no stock' }, '/x');
    expect(error).toMatchObject({
      status: 409,
      code: 'INSUFFICIENT_STOCK_AT_APPROVAL',
      instance: '/x',
      detail: 'no stock',
    });
    expect(mapDomainError({ kind: 'ProductNotFound', detail: 'missing' })).not.toHaveProperty(
      'instance',
    );
  });

  it('unwraps Ok and throws DomainErrorException for Err', () => {
    expect(unwrapOrThrow(ok(1))).toBe(1);
    expect(() => unwrapOrThrow(err({ kind: 'ProductNotFound', detail: 'missing' }))).toThrow(
      DomainErrorException,
    );
  });

  it('serializes domain errors as problem+json', () => {
    const captures: { status?: number; type?: string; body?: unknown } = {};
    new ProblemDetailsFilter().catch(
      new DomainErrorException({ kind: 'TransactionNotPending', detail: 'done' }),
      host(captures),
    );
    expect(captures.status).toBe(409);
    expect(captures.type).toBe('application/problem+json');
    expect(captures.body).toMatchObject({ status: 409, detail: 'done' });
  });

  it('serializes HttpException validation messages', () => {
    const captures: { status?: number; type?: string; body?: unknown } = {};
    new ProblemDetailsFilter().catch(
      new HttpException({ statusCode: 400, error: 'Bad Request', message: ['a', 'b'] }, 400),
      host(captures),
    );
    expect(captures.status).toBe(400);
    expect(captures.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect((captures.body as { errors: Array<{ field: string }> }).errors[0]?.field).toBe('a');
  });

  it('serializes plain HttpException messages', () => {
    const captures: { status?: number; type?: string; body?: unknown } = {};
    new ProblemDetailsFilter().catch(new HttpException('plain failure', 409), host(captures));
    expect(captures.status).toBe(409);
    expect(captures.body).toMatchObject({ detail: 'plain failure', title: 'HttpException' });
  });

  it('serializes object HttpException messages without error titles', () => {
    const captures: { status?: number; type?: string; body?: unknown } = {};
    new ProblemDetailsFilter().catch(
      new HttpException({ statusCode: 422, message: 'invalid' }, 422),
      host(captures),
    );
    expect(captures.body).toMatchObject({ detail: 'invalid', code: 'HTTP_422' });
  });

  it('serializes unknown exceptions as 500 without leaking details', () => {
    const captures: { status?: number; type?: string; body?: unknown } = {};
    new ProblemDetailsFilter().catch(new Error('secret'), host(captures));
    expect(captures.status).toBe(500);
    expect(JSON.stringify(captures.body)).not.toContain('secret');
  });
});
