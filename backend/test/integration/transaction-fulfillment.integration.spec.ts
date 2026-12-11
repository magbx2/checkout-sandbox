import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { TypeOrmCustomerRepository } from '../../src/modules/customers/infrastructure/typeorm-customer.repository';
import { TypeOrmDeliveryRepository } from '../../src/modules/deliveries/infrastructure/typeorm-delivery.repository';
import { ProductOrmEntity } from '../../src/modules/products/infrastructure/product.orm-entity';
import { TypeOrmTransactionFinalizerAdapter } from '../../src/modules/transactions/infrastructure/typeorm-transaction-finalizer.adapter';
import { TypeOrmTransactionRepository } from '../../src/modules/transactions/infrastructure/typeorm-transaction.repository';
import { ENTITIES } from '../../src/shared/infrastructure/persistence/data-source';
import { FakeIds } from '../helpers';
import type { Transaction } from '../../src/modules/transactions/domain/transaction.entity';

const RUN = process.env.RUN_INTEGRATION_TESTS === 'true';
const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://checkout:checkout@localhost:5433/checkout_test';

const productId = 'f0000000-0000-4000-8000-000000000001';
const customerId = 'f0000000-0000-4000-8000-000000000002';

const transaction = (
  id: string,
  reference: string,
  quantity: number,
  productIdOverride = productId,
): Transaction => ({
  id,
  reference,
  productId: productIdOverride,
  customerId,
  quantity,
  productAmountInCents: 1000000 * quantity,
  baseFeeInCents: 300000,
  deliveryFeeInCents: 800000,
  totalInCents: 1000000 * quantity + 1100000,
  currency: 'COP',
  status: 'PENDING',
  gatewayTransactionId: null,
  gatewayStatusMessage: null,
  cardBrand: null,
  cardLast4: null,
  idempotencyKey: `key-${reference}`,
  deliverySnapshot: {
    addressLine: 'Calle 123 #45-67',
    city: 'Bogotá',
    department: 'Cundinamarca',
    postalCode: '110111',
    contactPhone: '3001234567',
  },
  createdAt: new Date(),
  updatedAt: new Date(),
});

(RUN ? describe : describe.skip)('Transaction fulfillment integration', () => {
  let dataSource: DataSource;
  let transactions: TypeOrmTransactionRepository;
  let deliveries: TypeOrmDeliveryRepository;
  let finalizer: TypeOrmTransactionFinalizerAdapter;

  beforeEach(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: DATABASE_URL,
      entities: ENTITIES,
      synchronize: true,
      dropSchema: true,
    });
    await dataSource.initialize();

    const product = dataSource.getRepository(ProductOrmEntity);
    await product.save(
      [5, 1].map((stock, index) =>
        product.create({
          id: index === 0 ? productId : 'f0000000-0000-4000-8000-000000000003',
          name: `Product ${index}`,
          description: 'Description',
          priceInCents: 1000000,
          stock,
          imageUrl: 'http://localhost/image.webp',
        }),
      ),
    );

    const customers = new TypeOrmCustomerRepository(dataSource);
    const customer = await customers.upsertByEmail({
      fullName: 'Juan Pérez',
      email: 'juan@example.com',
      phone: '3001234567',
    });
    expect(customer.id).toBeDefined();
    await dataSource.query('UPDATE customers SET id = $1 WHERE email = $2', [customerId, customer.email]);

    transactions = new TypeOrmTransactionRepository(dataSource);
    deliveries = new TypeOrmDeliveryRepository(dataSource);
    finalizer = new TypeOrmTransactionFinalizerAdapter(dataSource, new FakeIds());
  });

  afterEach(async () => {
    await dataSource.destroy();
  });

  it('approves payment atomically with delivery creation and stock deduction', async () => {
    await transactions.create(transaction('e0000000-0000-4000-8000-000000000001', 'TX-1', 2));
    const result = await finalizer.finalize('e0000000-0000-4000-8000-000000000001', {
      status: 'APPROVED',
      gatewayTransactionId: 'gateway-1',
      statusMessage: 'approved',
      cardBrand: 'VISA',
      cardLast4: '4242',
    });
    expect(result.ok).toBe(true);
    const product = await dataSource.getRepository(ProductOrmEntity).findOneBy({ id: productId });
    expect(product?.stock).toBe(3);
    await expect(
      deliveries.findByTransactionId('e0000000-0000-4000-8000-000000000001'),
    ).resolves.toMatchObject({ status: 'PENDING_SHIPMENT', quantity: 2 });
  });

  it('is idempotent for duplicate approvals', async () => {
    const id = 'e0000000-0000-4000-8000-000000000002';
    await transactions.create(transaction(id, 'TX-2', 1));
    const outcome = {
      status: 'APPROVED' as const,
      gatewayTransactionId: 'gateway-2',
      statusMessage: 'approved',
      cardBrand: 'VISA',
      cardLast4: '4242',
    };
    await finalizer.finalize(id, outcome);
    await finalizer.finalize(id, outcome);
    const product = await dataSource.getRepository(ProductOrmEntity).findOneBy({ id: productId });
    expect(product?.stock).toBe(4);
    const all = await deliveries.findByTransactionId(id);
    expect(all).not.toBeNull();
  });

  it('leaves stock unchanged for declined payments', async () => {
    const id = 'e0000000-0000-4000-8000-000000000003';
    await transactions.create(transaction(id, 'TX-3', 2));
    const result = await finalizer.finalize(id, {
      status: 'DECLINED',
      gatewayTransactionId: 'gateway-3',
      statusMessage: 'declined',
      cardBrand: 'VISA',
      cardLast4: '0002',
    });
    expect(result.ok).toBe(true);
    const product = await dataSource.getRepository(ProductOrmEntity).findOneBy({ id: productId });
    expect(product?.stock).toBe(5);
    await expect(deliveries.findByTransactionId(id)).resolves.toBeNull();
  });

  it('prevents overselling the last unit under concurrent approvals', async () => {
    const firstId = 'e0000000-0000-4000-8000-000000000004';
    const secondId = 'e0000000-0000-4000-8000-000000000005';
    const lowStockProductId = 'f0000000-0000-4000-8000-000000000003';
    await transactions.create(transaction(firstId, 'TX-4', 1, lowStockProductId));
    await transactions.create(transaction(secondId, 'TX-5', 1, lowStockProductId));

    const outcome = {
      status: 'APPROVED' as const,
      gatewayTransactionId: 'gateway-4',
      statusMessage: 'approved',
      cardBrand: 'VISA',
      cardLast4: '4242',
    };
    const [first, second] = await Promise.all([
      finalizer.finalize(firstId, outcome),
      finalizer.finalize(secondId, { ...outcome, gatewayTransactionId: 'gateway-5' }),
    ]);
    expect([first, second].filter((result) => result.ok)).toHaveLength(1);
    expect([first, second].filter((result) => !result.ok)).toHaveLength(1);
    const stock = await dataSource.getRepository(ProductOrmEntity).findOneBy({ id: lowStockProductId });
    expect(stock?.stock).toBe(0);
    const untouched = await dataSource.getRepository(ProductOrmEntity).findOneBy({ id: productId });
    expect(untouched?.stock).toBe(5);
  });

  it('upserts customers by email reusing the existing id', async () => {
    const customers = new TypeOrmCustomerRepository(dataSource);
    const updated = await customers.upsertByEmail({
      fullName: 'Juan Actualizado',
      email: 'JUAN@example.com',
      phone: '3009999999',
    });
    expect(updated.id).toBe(customerId);
    expect(updated.fullName).toBe('Juan Actualizado');
    expect(updated.phone).toBe('3009999999');
  });
});
