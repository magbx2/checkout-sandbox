import { ok, type Result } from '../../../shared/rop/result';
import type { DomainError } from '../../../shared/domain/domain-error';
import type { Product } from '../domain/product.entity';
import type { ProductRepositoryPort } from '../domain/product.repository.port';

export class ListProductsUseCase {
  constructor(private readonly products: ProductRepositoryPort) {}

  async execute(): Promise<Result<Product[], DomainError>> {
    return ok(await this.products.findAll());
  }
}
