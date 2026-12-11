import type { Response } from 'express';
import type { CreateTransactionUseCase } from '../../src/modules/transactions/application/create-transaction.use-case';
import type { GetTransactionByIdUseCase, TransactionDetailView } from '../../src/modules/transactions/application/get-transaction-by-id.use-case';
import type { ProcessPaymentUseCase } from '../../src/modules/transactions/application/process-payment.use-case';
import { TransactionsController } from '../../src/modules/transactions/interface/transactions.controller';
import { DomainErrorException } from '../../src/shared/interface/domain-error.exception';
import { err, ok } from '../../src/shared/rop/result';
import { product, transaction } from '../helpers';

const detail = (): TransactionDetailView => ({ ...transaction({ status: 'APPROVED' }), product: product(), delivery: null });

const controller = (options: {
  create?: CreateTransactionUseCase['execute'];
  pay?: ProcessPaymentUseCase['execute'];
  get?: GetTransactionByIdUseCase['execute'];
} = {}): TransactionsController => {
  const createUseCase = { execute: options.create ?? (async () => ok(transaction())) };
  const payUseCase = { execute: options.pay ?? (async () => ok(transaction({ status: 'APPROVED' }))) };
  const getUseCase = { execute: options.get ?? (async () => ok(detail())) };
  return new TransactionsController(
    createUseCase as unknown as CreateTransactionUseCase,
    payUseCase as unknown as ProcessPaymentUseCase,
    getUseCase as unknown as GetTransactionByIdUseCase,
  );
};

const response = (): { response: Response; headers: Record<string, string> } => {
  const headers: Record<string, string> = {};
  return {
    headers,
    response: {
      header: (name: string, value: string) => {
        headers[name] = value;
      },
    } as unknown as Response,
  };
};

const dto = {
  productId: product().id,
  quantity: 2,
  customer: { fullName: 'Juan Pérez', email: 'juan@example.com', phone: '3001234567' },
  delivery: {
    addressLine: 'Calle 123 #45-67',
    city: 'Bogotá',
    department: 'Cundinamarca',
    postalCode: '110111',
    contactPhone: '3001234567',
  },
};

describe('TransactionsController', () => {
  it('creates transactions with a Location header', async () => {
    const { response: res, headers } = response();
    const result = await controller().create(dto, 'test-key-001', res);
    expect(result.status).toBe('APPROVED');
    expect(headers.Location).toBe(`/api/v1/transactions/${transaction().id}`);
  });

  it('rejects missing idempotency keys through the use case', async () => {
    const { response: res } = response();
    const failing = controller({
      create: async () => err({ kind: 'ValidationFailed', detail: 'missing key' }),
    });
    await expect(failing.create(dto, undefined, res)).rejects.toBeInstanceOf(DomainErrorException);
  });

  it('executes payments and returns detail', async () => {
    const result = await controller().pay(transaction().id, {
      cardToken: 'tok_test',
      acceptanceToken: 'acceptance',
      installments: 1,
    });
    expect(result.status).toBe('APPROVED');
  });

  it('maps payment domain errors', async () => {
    const failing = controller({
      pay: async () => err({ kind: 'InsufficientStockAtApproval', detail: 'sold out' }),
    });
    await expect(
      failing.pay(transaction().id, { cardToken: 'tok', acceptanceToken: 'a', installments: 1 }),
    ).rejects.toBeInstanceOf(DomainErrorException);
  });

  it('gets transaction detail', async () => {
    await expect(controller().detail(transaction().id)).resolves.toMatchObject({
      id: transaction().id,
      product: { id: product().id },
    });
  });
});
