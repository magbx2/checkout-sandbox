import type {
  AcceptanceTerms,
  ChargeRequest,
  GatewayTransactionResult,
  PaymentGatewayPort,
} from '../../../src/modules/payments/domain/payment-gateway.port';
import { IntegritySignatureService } from '../../../src/modules/payments/domain/integrity-signature.service';
import { CreateTransactionUseCase } from '../../../src/modules/transactions/application/create-transaction.use-case';
import { ProcessPaymentUseCase } from '../../../src/modules/transactions/application/process-payment.use-case';
import type { Transaction } from '../../../src/modules/transactions/domain/transaction.entity';
import {
  config,
  FakeClock,
  FakeFinalizer,
  FakeIds,
  InMemoryCustomerRepository,
  InMemoryProductRepository,
  InMemoryTransactionRepository,
  product,
  stockConflict,
  transaction,
} from '../../helpers';

const approvedResult = (id = 'gateway-1'): GatewayTransactionResult => ({
  gatewayTransactionId: id,
  status: 'APPROVED',
  statusMessage: 'approved',
  cardBrand: 'VISA',
  cardLast4: '4242',
});

class FakeGateway implements PaymentGatewayPort {
  chargeResult: GatewayTransactionResult = approvedResult();
  statusResults: GatewayTransactionResult[] = [];
  throwsOnCharge = false;
  throwsOnStatus = false;
  voided: string[] = [];
  voidFails = false;

  async getMerchantAcceptanceToken(): Promise<AcceptanceTerms> {
    return { acceptanceToken: 'token', acceptancePermalink: 'https://terms.test' };
  }
  async createCharge(_request: ChargeRequest): Promise<GatewayTransactionResult> {
    if (this.throwsOnCharge) throw new Error('gateway down');
    return this.chargeResult;
  }
  async getTransactionStatus(): Promise<GatewayTransactionResult> {
    if (this.throwsOnStatus) throw new Error('gateway down');
    return this.statusResults.shift() ?? approvedResult();
  }
  async voidTransaction(id: string): Promise<void> {
    if (this.voidFails) throw new Error('void failed');
    this.voided.push(id);
  }
}

const createUseCase = (
  overrides: {
    products?: InMemoryProductRepository;
    customers?: InMemoryCustomerRepository;
    transactions?: InMemoryTransactionRepository;
  } = {},
): {
  useCase: CreateTransactionUseCase;
  products: InMemoryProductRepository;
  customers: InMemoryCustomerRepository;
  transactions: InMemoryTransactionRepository;
} => {
  const products = overrides.products ?? new InMemoryProductRepository();
  const customers = overrides.customers ?? new InMemoryCustomerRepository();
  const transactions = overrides.transactions ?? new InMemoryTransactionRepository();
  return {
    useCase: new CreateTransactionUseCase(
      products,
      customers,
      transactions,
      new FakeClock(),
      new FakeIds(),
      config,
    ),
    products,
    customers,
    transactions,
  };
};

const input = {
  productId: product().id,
  quantity: 2,
  customer: { fullName: 'Juan Pérez', email: 'JUAN@example.com', phone: '3001234567' },
  delivery: {
    addressLine: 'Calle 123 #45-67',
    city: 'Bogotá',
    department: 'Cundinamarca',
    postalCode: '110111',
    contactPhone: '3001234567',
  },
  idempotencyKey: 'test-key-001',
};

const processUseCase = (
  options: {
    transactions?: InMemoryTransactionRepository;
    customers?: InMemoryCustomerRepository;
    gateway?: FakeGateway;
    finalizer?: FakeFinalizer;
  } = {},
): {
  useCase: ProcessPaymentUseCase;
  transactions: InMemoryTransactionRepository;
  customers: InMemoryCustomerRepository;
  gateway: FakeGateway;
  finalizer: FakeFinalizer;
} => {
  const transactions = options.transactions ?? new InMemoryTransactionRepository();
  const customers = options.customers ?? new InMemoryCustomerRepository();
  const gateway = options.gateway ?? new FakeGateway();
  const finalizer = options.finalizer ?? new FakeFinalizer();
  return {
    useCase: new ProcessPaymentUseCase(
      transactions,
      customers,
      gateway,
      new IntegritySignatureService(config.gatewayIntegritySecret),
      finalizer,
      config,
      async () => undefined,
    ),
    transactions,
    customers,
    gateway,
    finalizer,
  };
};

const paymentInput = {
  transactionId: transaction().id,
  cardToken: 'tok_test_approved_4242',
  acceptanceToken: 'acceptance-token',
  installments: 1,
};

describe('CreateTransactionUseCase', () => {
  it('validates the idempotency key', async () => {
    const { useCase } = createUseCase();
    const result = await useCase.execute({ ...input, idempotencyKey: 'short' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('ValidationFailed');
  });

  it('validates the quantity', async () => {
    const { useCase } = createUseCase();
    const result = await useCase.execute({ ...input, quantity: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('InvalidQuantity');
  });

  it('returns an existing transaction for a duplicate idempotency key', async () => {
    const transactions = new InMemoryTransactionRepository();
    const existing = transaction();
    transactions.items.push(existing);
    const { useCase } = createUseCase({ transactions });
    const result = await useCase.execute(input);
    expect(result).toEqual({ ok: true, value: existing });
  });

  it('rejects unknown products', async () => {
    const { useCase } = createUseCase({ products: new InMemoryProductRepository([]) });
    const result = await useCase.execute(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('ProductNotFound');
  });

  it('rejects quantities above stock', async () => {
    const { useCase } = createUseCase({
      products: new InMemoryProductRepository([product({ stock: 1 })]),
    });
    const result = await useCase.execute(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('InsufficientStock');
  });

  it('creates a PENDING transaction with integer centavo amounts', async () => {
    const { useCase, customers, transactions } = createUseCase();
    const result = await useCase.execute(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      productAmountInCents: 2000000,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 800000,
      totalInCents: 3100000,
      currency: 'COP',
      status: 'PENDING',
      idempotencyKey: 'test-key-001',
    });
    expect(customers.customers[0]?.email).toBe('juan@example.com');
    expect(transactions.items).toHaveLength(1);
  });

  it('returns the winner transaction after a unique violation race', async () => {
    const transactions = new InMemoryTransactionRepository();
    const winner = transaction({ id: 'winner', idempotencyKey: 'test-key-001' });
    transactions.create = async (candidate: Transaction): Promise<Transaction> => {
      transactions.items.push(winner);
      void candidate;
      throw Object.assign(new Error('duplicate'), { code: '23505' });
    };
    const { useCase } = createUseCase({ transactions });
    const result = await useCase.execute(input);
    expect(result).toEqual({ ok: true, value: winner });
  });
});

describe('ProcessPaymentUseCase', () => {
  const setup = async (
    overrides: { transaction?: Transaction | null } = {},
  ): Promise<ReturnType<typeof processUseCase>> => {
    const harness = processUseCase();
    const stored = overrides.transaction === undefined ? transaction() : overrides.transaction;
    if (stored) harness.transactions.items.push(stored);
    harness.customers.customers.push({
      id: transaction().customerId,
      fullName: 'Juan Pérez',
      email: 'juan@example.com',
      phone: '3001234567',
      createdAt: new Date(),
    });
    return harness;
  };

  it('requires a card token', async () => {
    const harness = await setup();
    const result = await harness.useCase.execute({ ...paymentInput, cardToken: '' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('InvalidCardToken');
  });

  it('validates installments', async () => {
    const harness = await setup();
    const result = await harness.useCase.execute({ ...paymentInput, installments: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('ValidationFailed');
  });

  it('returns TransactionNotFound', async () => {
    const harness = processUseCase();
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('TransactionNotFound');
  });

  it('is idempotent for non-pending transactions', async () => {
    const harness = await setup({ transaction: transaction({ status: 'APPROVED' }) });
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(true);
    expect(harness.gateway.chargeResult.gatewayTransactionId).toBe('gateway-1');
    expect(harness.finalizer.outcome).toBeNull();
  });

  it('fails when the customer is missing', async () => {
    const harness = await setup();
    harness.customers.customers = [];
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('ValidationFailed');
  });

  it('maps gateway failures to GatewayUnavailable', async () => {
    const harness = await setup();
    harness.gateway.throwsOnCharge = true;
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('GatewayUnavailable');
  });

  it('finalizes approved payments', async () => {
    const harness = await setup();
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(true);
    expect(harness.finalizer.outcome).toMatchObject({
      status: 'APPROVED',
      gatewayTransactionId: 'gateway-1',
      cardLast4: '4242',
    });
  });

  it('polls a pending gateway response until resolved', async () => {
    const harness = await setup();
    harness.gateway.chargeResult = { ...approvedResult(), status: 'PENDING', statusMessage: null };
    harness.gateway.statusResults = [
      { ...approvedResult('gateway-2'), status: 'PENDING' },
      approvedResult('gateway-2'),
    ];
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(true);
    expect(harness.finalizer.outcome?.status).toBe('APPROVED');
  });

  it('returns GatewayUnavailable when polling fails', async () => {
    const harness = await setup();
    harness.gateway.chargeResult = { ...approvedResult(), status: 'PENDING' };
    harness.gateway.throwsOnStatus = true;
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('GatewayUnavailable');
  });

  it('voids the gateway charge when stock is exhausted at approval', async () => {
    const harness = await setup();
    harness.finalizer.result = stockConflict();
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(false);
    expect(harness.gateway.voided).toEqual(['gateway-1']);
  });

  it('returns a still-pending transaction after the polling window', async () => {
    const harness = await setup();
    harness.gateway.chargeResult = { ...approvedResult(), status: 'PENDING', statusMessage: null };
    harness.gateway.statusResults = [
      { ...approvedResult(), status: 'PENDING' },
      { ...approvedResult(), status: 'PENDING' },
    ];
    harness.finalizer.result = { ok: true, value: transaction({ status: 'PENDING' }) };
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(true);
    expect(harness.finalizer.outcome?.status).toBe('PENDING');
  });

  it('uses the default polling delay when none is injected', async () => {
    const transactions = new InMemoryTransactionRepository();
    const customers = new InMemoryCustomerRepository();
    const gateway = new FakeGateway();
    gateway.chargeResult = { ...approvedResult(), status: 'PENDING' };
    gateway.statusResults = [approvedResult()];
    const finalizer = new FakeFinalizer();
    const useCase = new ProcessPaymentUseCase(
      transactions,
      customers,
      gateway,
      new IntegritySignatureService(config.gatewayIntegritySecret),
      finalizer,
      { ...config, gatewayPollIntervalMs: 1 },
    );
    transactions.items.push(transaction());
    customers.customers.push({
      id: transaction().customerId,
      fullName: 'Juan',
      email: 'juan@example.com',
      phone: '3001234567',
      createdAt: new Date(),
    });
    await expect(useCase.execute(paymentInput)).resolves.toMatchObject({ ok: true });
    expect(finalizer.outcome?.status).toBe('APPROVED');
  });

  it('ignores best-effort void failures', async () => {
    const harness = await setup();
    harness.finalizer.result = stockConflict();
    harness.gateway.voidFails = true;
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('InsufficientStockAtApproval');
  });

  it('propagates non-stock finalizer errors without voiding', async () => {
    const harness = await setup();
    harness.finalizer.result = {
      ok: false,
      error: { kind: 'GatewayDeclined', detail: 'declined' },
    };
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(false);
    expect(harness.gateway.voided).toHaveLength(0);
  });

  it('finalizes declined payments without voiding', async () => {
    const harness = await setup();
    const declined = { ...approvedResult(), status: 'DECLINED' as const, statusMessage: 'declined' };
    harness.gateway.chargeResult = declined;
    harness.finalizer.result = { ok: true, value: transaction({ status: 'DECLINED' }) };
    const result = await harness.useCase.execute(paymentInput);
    expect(result.ok).toBe(true);
    expect(harness.gateway.voided).toHaveLength(0);
  });
});
