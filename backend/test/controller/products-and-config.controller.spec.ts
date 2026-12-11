import { ConfigController } from '../../src/modules/payments/interface/config.controller';
import { GetFeeConfigurationUseCase } from '../../src/modules/payments/application/get-fee-configuration.use-case';
import type { PaymentGatewayPort } from '../../src/modules/payments/domain/payment-gateway.port';
import { GetProductByIdUseCase } from '../../src/modules/products/application/get-product-by-id.use-case';
import { ListProductsUseCase } from '../../src/modules/products/application/list-products.use-case';
import { ProductsController } from '../../src/modules/products/interface/products.controller';
import { DomainErrorException } from '../../src/shared/interface/domain-error.exception';
import { config, InMemoryProductRepository, product } from '../helpers';

class Gateway implements PaymentGatewayPort {
  async getMerchantAcceptanceToken(): Promise<{ acceptanceToken: string; acceptancePermalink: string }> {
    return { acceptanceToken: 'token', acceptancePermalink: 'https://terms.test' };
  }
  async createCharge(): Promise<never> {
    throw new Error('not used');
  }
  async getTransactionStatus(): Promise<never> {
    throw new Error('not used');
  }
  async voidTransaction(): Promise<void> {
    throw new Error('not used');
  }
}

describe('ProductsController and ConfigController', () => {
  it('lists products under a data envelope', async () => {
    const repository = new InMemoryProductRepository([product()]);
    const controller = new ProductsController(
      new ListProductsUseCase(repository),
      new GetProductByIdUseCase(repository),
    );
    await expect(controller.list()).resolves.toEqual({ data: [product()] });
  });

  it('returns product detail and maps missing products to 404', async () => {
    const repository = new InMemoryProductRepository([product()]);
    const controller = new ProductsController(
      new ListProductsUseCase(repository),
      new GetProductByIdUseCase(repository),
    );
    await expect(controller.detail(product().id)).resolves.toEqual(product());
    await expect(
      controller.detail('a0000000-0000-4000-8000-000000000099'),
    ).rejects.toBeInstanceOf(DomainErrorException);
  });

  it('returns fee configuration', async () => {
    const controller = new ConfigController(new GetFeeConfigurationUseCase(config, new Gateway()));
    await expect(controller.fees()).resolves.toMatchObject({
      baseFeeInCents: 300000,
      deliveryFeeInCents: 800000,
      currency: 'COP',
      acceptanceToken: 'token',
    });
  });
});
