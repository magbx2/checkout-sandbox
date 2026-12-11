import type { DomainError } from '../../../shared/domain/domain-error';
import { err, ok, type Result } from '../../../shared/rop/result';
import type { Product } from '../domain/product.entity';
import type { ProductRepositoryPort } from '../domain/product.repository.port';

export class GetProductByIdUseCase {
  constructor(private readonly products: ProductRepositoryPort) {}

  async execute(id: string): Promise<Result<Product, DomainError>> {
    const product = await this.products.findById(id);
    if (!product) {
      return err({ kind: 'ProductNotFound', detail: `Product ${id} does not exist.` });
    }
    return ok(product);
  }
}
