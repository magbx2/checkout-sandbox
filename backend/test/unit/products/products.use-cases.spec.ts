import { GetFeeConfigurationUseCase } from '../../../src/modules/payments/application/get-fee-configuration.use-case';
import type {
  AcceptanceTerms,
  ChargeRequest,
  GatewayTransactionResult,
  PaymentGatewayPort,
} from '../../../src/modules/payments/domain/payment-gateway.port';
import { GetProductByIdUseCase } from '../../../src/modules/products/application/get-product-by-id.use-case';
import { ListProductsUseCase } from '../../../src/modules/products/application/list-products.use-case';
import { config, InMemoryProductRepository, product } from '../../helpers';

class FakeGateway implements PaymentGatewayPort {
  shouldFail = false;
  async getMerchantAcceptanceToken(): Promise<AcceptanceTerms> {
    if (this.shouldFail) throw new Error('down');
    return { acceptanceToken: 'token', acceptancePermalink: 'https://terms.test' };
  }
  async createCharge(_request: ChargeRequest): Promise<GatewayTransactionResult> {
    throw new Error('not used');
  }
  async getTransactionStatus(): Promise<GatewayTransactionResult> {
    throw new Error('not used');
  }
  async voidTransaction(): Promise<void> {
    throw new Error('not used');
  }
}

describe('Product and fee use cases', () => {
  it('lists products', async () => {
    const repository = new InMemoryProductRepository([product()]);
    await expect(new ListProductsUseCase(repository).execute()).resolves.toEqual({
      ok: true,
      value: [product()],
    });
  });

  it('returns a product by id', async () => {
    const repository = new InMemoryProductRepository([product()]);
    const result = await new GetProductByIdUseCase(repository).execute(product().id);
    expect(result.ok).toBe(true);
  });

  it('returns ProductNotFound for unknown ids', async () => {
    const result = await new GetProductByIdUseCase(new InMemoryProductRepository()).execute(
      'a0000000-0000-4000-8000-000000000099',
    );
    expect(result).toEqual({
      ok: false,
      error: { kind: 'ProductNotFound', detail: 'Product a0000000-0000-4000-8000-000000000099 does not exist.' },
    });
  });

  it('returns fee configuration with acceptance terms', async () => {
    const gateway = new FakeGateway();
    const result = await new GetFeeConfigurationUseCase(config, gateway).execute();
    expect(result).toEqual({
      ok: true,
      value: {
        baseFeeInCents: 300000,
        deliveryFeeInCents: 800000,
        currency: 'COP',
        acceptanceToken: 'token',
        acceptancePermalink: 'https://terms.test',
      },
    });
  });

  it('returns GatewayUnavailable when acceptance terms fail', async () => {
    const gateway = new FakeGateway();
    gateway.shouldFail = true;
    const result = await new GetFeeConfigurationUseCase(config, gateway).execute();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('GatewayUnavailable');
  });
});
