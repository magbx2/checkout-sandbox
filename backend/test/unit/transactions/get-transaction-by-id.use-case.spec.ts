import type { GatewayTransactionResult, PaymentGatewayPort } from '../../../src/modules/payments/domain/payment-gateway.port';
import { GetTransactionByIdUseCase } from '../../../src/modules/transactions/application/get-transaction-by-id.use-case';
import {
  FakeFinalizer,
  InMemoryDeliveryRepository,
  InMemoryProductRepository,
  InMemoryTransactionRepository,
  product,
  transaction,
} from '../../helpers';

class FakeGateway implements PaymentGatewayPort {
  result: GatewayTransactionResult = {
    gatewayTransactionId: 'gateway-1',
    status: 'APPROVED',
    statusMessage: 'approved',
    cardBrand: 'VISA',
    cardLast4: '4242',
  };
  shouldFail = false;
  async getMerchantAcceptanceToken(): Promise<never> {
    throw new Error('not used');
  }
  async createCharge(): Promise<never> {
    throw new Error('not used');
  }
  async getTransactionStatus(): Promise<GatewayTransactionResult> {
    if (this.shouldFail) throw new Error('down');
    return this.result;
  }
  async voidTransaction(): Promise<void> {
    throw new Error('not used');
  }
}

const harness = (): {
  useCase: GetTransactionByIdUseCase;
  transactions: InMemoryTransactionRepository;
  deliveries: InMemoryDeliveryRepository;
  gateway: FakeGateway;
  finalizer: FakeFinalizer;
} => {
  const transactions = new InMemoryTransactionRepository();
  const deliveries = new InMemoryDeliveryRepository();
  const gateway = new FakeGateway();
  const finalizer = new FakeFinalizer();
  return {
    useCase: new GetTransactionByIdUseCase(
      transactions,
      new InMemoryProductRepository([product()]),
      deliveries,
      gateway,
      finalizer,
    ),
    transactions,
    deliveries,
    gateway,
    finalizer,
  };
};

describe('GetTransactionByIdUseCase', () => {
  it('returns TransactionNotFound', async () => {
    const { useCase } = harness();
    const result = await useCase.execute(transaction().id);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('TransactionNotFound');
  });

  it('returns a non-pending transaction with product and delivery detail', async () => {
    const { useCase, transactions, deliveries } = harness();
    transactions.items.push(transaction({ status: 'APPROVED' }));
    deliveries.items.push({
      id: 'delivery-1',
      transactionId: transaction().id,
      customerId: transaction().customerId,
      productId: transaction().productId,
      quantity: 2,
      addressLine: 'Calle 123',
      city: 'Bogotá',
      department: 'Cundinamarca',
      postalCode: '110111',
      contactPhone: '3001234567',
      status: 'PENDING_SHIPMENT',
      createdAt: new Date(),
    });
    const result = await useCase.execute(transaction().id);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.product?.id).toBe(product().id);
      expect(result.value.delivery?.id).toBe('delivery-1');
    }
  });

  it('reconciles a pending transaction with the gateway', async () => {
    const { useCase, transactions, finalizer } = harness();
    transactions.items.push(transaction({ status: 'PENDING', gatewayTransactionId: 'gateway-1' }));
    finalizer.result = { ok: true, value: transaction({ status: 'APPROVED' }) };
    const result = await useCase.execute(transaction().id);
    expect(result.ok).toBe(true);
    expect(finalizer.outcome).toMatchObject({ status: 'APPROVED' });
  });

  it('does not finalize when the gateway still reports pending', async () => {
    const { useCase, transactions, gateway, finalizer } = harness();
    transactions.items.push(transaction({ status: 'PENDING', gatewayTransactionId: 'gateway-1' }));
    gateway.result = { ...gateway.result, status: 'PENDING' };
    const result = await useCase.execute(transaction().id);
    expect(result.ok).toBe(true);
    expect(finalizer.outcome).toBeNull();
  });

  it('keeps the transaction when the finalizer rejects reconciliation', async () => {
    const { useCase, transactions, finalizer } = harness();
    transactions.items.push(transaction({ status: 'PENDING', gatewayTransactionId: 'gateway-1' }));
    finalizer.result = {
      ok: false,
      error: { kind: 'InsufficientStockAtApproval', detail: 'sold out' },
    };
    const result = await useCase.execute(transaction().id);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.status).toBe('PENDING');
  });

  it('keeps pending transactions when reconciliation fails', async () => {
    const { useCase, transactions, gateway } = harness();
    transactions.items.push(transaction({ status: 'PENDING', gatewayTransactionId: 'gateway-1' }));
    gateway.shouldFail = true;
    const result = await useCase.execute(transaction().id);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.status).toBe('PENDING');
  });
});
