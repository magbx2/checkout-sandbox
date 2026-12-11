import { GetCustomerByIdUseCase } from '../../src/modules/customers/application/get-customer-by-id.use-case';
import { GetDeliveryByIdUseCase } from '../../src/modules/deliveries/application/get-delivery-by-id.use-case';
import type { Delivery } from '../../src/modules/deliveries/domain/delivery.entity';

const customer = {
  id: 'c1',
  fullName: 'Juan Pérez',
  email: 'juan@example.com',
  phone: '3001234567',
  createdAt: new Date(),
};

const delivery: Delivery = {
  id: 'd1',
  transactionId: 't1',
  customerId: 'c1',
  productId: 'p1',
  quantity: 1,
  addressLine: 'Calle 123',
  city: 'Bogotá',
  department: 'Cundinamarca',
  postalCode: '110111',
  contactPhone: '3001234567',
  status: 'PENDING_SHIPMENT',
  createdAt: new Date(),
};

describe('Customer and delivery read use cases', () => {
  it('returns customers by id', async () => {
    const useCase = new GetCustomerByIdUseCase({
      findById: async () => customer,
      upsertByEmail: async () => customer,
    });
    await expect(useCase.execute('c1')).resolves.toEqual({ ok: true, value: customer });
  });

  it('returns CustomerNotFound-like validation errors', async () => {
    const useCase = new GetCustomerByIdUseCase({
      findById: async () => null,
      upsertByEmail: async () => customer,
    });
    const result = await useCase.execute('c2');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('ValidationFailed');
  });

  it('returns deliveries by id', async () => {
    const useCase = new GetDeliveryByIdUseCase({
      findById: async () => delivery,
      findByTransactionId: async () => delivery,
    });
    await expect(useCase.execute('d1')).resolves.toEqual({ ok: true, value: delivery });
  });

  it('returns not-found errors for deliveries', async () => {
    const useCase = new GetDeliveryByIdUseCase({
      findById: async () => null,
      findByTransactionId: async () => null,
    });
    const result = await useCase.execute('d2');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('ValidationFailed');
  });
});
