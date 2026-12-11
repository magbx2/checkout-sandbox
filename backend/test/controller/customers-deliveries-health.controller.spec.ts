import { CustomersController } from '../../src/modules/customers/interface/customers.controller';
import { DeliveriesController } from '../../src/modules/deliveries/interface/deliveries.controller';
import { HealthController } from '../../src/shared/interface/health.controller';
import { DomainErrorException } from '../../src/shared/interface/domain-error.exception';
import { err, ok } from '../../src/shared/rop/result';

const customer = { id: 'c1', fullName: 'Juan', email: 'juan@example.com', phone: '3001234567', createdAt: new Date() };
const delivery = {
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
  status: 'PENDING_SHIPMENT' as const,
  createdAt: new Date(),
};

describe('Read-only controllers and health', () => {
  it('returns customers or throws not-found', async () => {
    const controller = new CustomersController({ execute: async () => ok(customer) } as never);
    await expect(controller.detail('c1')).resolves.toEqual(customer);
    const missing = new CustomersController({
      execute: async () => err({ kind: 'ValidationFailed', detail: 'missing' }),
    } as never);
    await expect(missing.detail('c2')).rejects.toBeInstanceOf(DomainErrorException);
  });

  it('returns deliveries or throws not-found', async () => {
    const controller = new DeliveriesController({ execute: async () => ok(delivery) } as never);
    await expect(controller.detail('d1')).resolves.toEqual(delivery);
    const missing = new DeliveriesController({
      execute: async () => err({ kind: 'ValidationFailed', detail: 'missing' }),
    } as never);
    await expect(missing.detail('d2')).rejects.toBeInstanceOf(DomainErrorException);
  });

  it('reports healthy status', () => {
    expect(new HealthController().check()).toMatchObject({ status: 'ok' });
  });
});
