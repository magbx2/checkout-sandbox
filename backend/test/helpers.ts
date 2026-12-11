import type { AppConfig } from '../src/config/env.config';
import type { Delivery } from '../src/modules/deliveries/domain/delivery.entity';
import type { DeliveryRepositoryPort } from '../src/modules/deliveries/domain/delivery.repository.port';
import type { Customer, CustomerUpsertInput } from '../src/modules/customers/domain/customer.entity';
import type { CustomerRepositoryPort } from '../src/modules/customers/domain/customer.repository.port';
import type { Product } from '../src/modules/products/domain/product.entity';
import type { ProductRepositoryPort } from '../src/modules/products/domain/product.repository.port';
import type { Transaction } from '../src/modules/transactions/domain/transaction.entity';
import type { TransactionRepositoryPort } from '../src/modules/transactions/domain/transaction.repository.port';
import type { GatewayOutcome, TransactionFinalizerPort } from '../src/modules/transactions/domain/transaction-finalizer.port';
import { err, ok, type Result } from '../src/shared/rop/result';
import type { DomainError } from '../src/shared/domain/domain-error';

export const config: AppConfig = {
  port: 3000,
  databaseUrl: 'postgres://localhost/test',
  baseFeeInCents: 300000,
  deliveryFeeInCents: 800000,
  gatewayBaseUrl: 'https://gateway.test/v1',
  gatewayPublicKey: 'pub_test',
  gatewayPrivateKey: 'prv_test',
  gatewayIntegritySecret: 'integrity-secret',
  gatewayEventsSecret: 'events-secret',
  frontendOrigin: 'http://localhost:5173',
  paymentGatewayDriver: 'fake',
  gatewayPollMaxAttempts: 2,
  gatewayPollIntervalMs: 0,
  databaseMigrate: false,
  databaseLogging: false,
};

export const product = (overrides: Partial<Product> = {}): Product => ({
  id: 'a0000000-0000-4000-8000-000000000001',
  name: 'Test product',
  description: 'Test description',
  priceInCents: 1000000,
  stock: 5,
  imageUrl: 'http://localhost:5173/images/products/test.webp',
  createdAt: new Date('2026-12-10T00:00:00.000Z'),
  updatedAt: new Date('2026-12-10T00:00:00.000Z'),
  ...overrides,
});

export const transaction = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: 'b0000000-0000-4000-8000-000000000001',
  reference: 'TX-20261210-ABC123',
  productId: product().id,
  customerId: 'c0000000-0000-4000-8000-000000000001',
  quantity: 2,
  productAmountInCents: 2000000,
  baseFeeInCents: 300000,
  deliveryFeeInCents: 800000,
  totalInCents: 3100000,
  currency: 'COP',
  status: 'PENDING',
  gatewayTransactionId: null,
  gatewayStatusMessage: null,
  cardBrand: null,
  cardLast4: null,
  idempotencyKey: 'test-key-001',
  deliverySnapshot: {
    addressLine: 'Calle 123 #45-67',
    city: 'Bogotá',
    department: 'Cundinamarca',
    postalCode: '110111',
    contactPhone: '3001234567',
  },
  createdAt: new Date('2026-12-10T00:00:00.000Z'),
  updatedAt: new Date('2026-12-10T00:00:00.000Z'),
  ...overrides,
});

export class InMemoryProductRepository implements ProductRepositoryPort {
  constructor(public items: Product[] = [product()]) {}
  async findAll(): Promise<Product[]> {
    return this.items;
  }
  async findById(id: string): Promise<Product | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }
}

export class InMemoryCustomerRepository implements CustomerRepositoryPort {
  customers: Customer[] = [];
  async findById(id: string): Promise<Customer | null> {
    return this.customers.find((item) => item.id === id) ?? null;
  }
  async upsertByEmail(input: CustomerUpsertInput): Promise<Customer> {
    const existing = this.customers.find((item) => item.email === input.email);
    if (existing) {
      existing.fullName = input.fullName;
      existing.phone = input.phone;
      return existing;
    }
    const created: Customer = {
      id: `customer-${this.customers.length + 1}`,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      createdAt: new Date(),
    };
    this.customers.push(created);
    return created;
  }
}

export class InMemoryTransactionRepository implements TransactionRepositoryPort {
  items: Transaction[] = [];
  createError: unknown = null;
  async findById(id: string): Promise<Transaction | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }
  async findByReference(reference: string): Promise<Transaction | null> {
    return this.items.find((item) => item.reference === reference) ?? null;
  }
  async findByIdempotencyKey(key: string): Promise<Transaction | null> {
    return this.items.find((item) => item.idempotencyKey === key) ?? null;
  }
  async create(item: Transaction): Promise<Transaction> {
    if (this.createError) {
      const error = this.createError;
      this.createError = null;
      throw error;
    }
    this.items.push(item);
    return item;
  }
  async update(item: Transaction): Promise<Transaction> {
    this.items = this.items.map((entry) => (entry.id === item.id ? item : entry));
    return item;
  }
}

export class InMemoryDeliveryRepository implements DeliveryRepositoryPort {
  items: Delivery[] = [];
  async findById(id: string): Promise<Delivery | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }
  async findByTransactionId(transactionId: string): Promise<Delivery | null> {
    return this.items.find((item) => item.transactionId === transactionId) ?? null;
  }
}

export class FakeFinalizer implements TransactionFinalizerPort {
  outcome: GatewayOutcome | null = null;
  result: Result<Transaction, DomainError> | null = null;
  async finalize(transactionId: string, outcome: GatewayOutcome): Promise<Result<Transaction, DomainError>> {
    this.outcome = outcome;
    if (this.result) return this.result;
    const base = transaction({ id: transactionId, status: outcome.status });
    return ok(base);
  }
}

export class FakeClock {
  constructor(private readonly date = new Date('2026-12-10T12:00:00.000Z')) {}
  now(): Date {
    return this.date;
  }
}

export class FakeIds {
  private counter = 0;
  newId(): string {
    this.counter += 1;
    return `00000000-0000-4000-8000-${String(this.counter).padStart(12, '0')}`;
  }
  newReference(): string {
    return 'TX-20261210-ABC123';
  }
}

export const stockConflict = (): Result<Transaction, DomainError> =>
  err({ kind: 'InsufficientStockAtApproval', detail: 'Stock exhausted' });
