import { Inject, Injectable } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { DATA_SOURCE } from '../../../shared/tokens';
import type { Product } from '../domain/product.entity';
import type { ProductRepositoryPort } from '../domain/product.repository.port';
import { ProductOrmEntity } from './product.orm-entity';

export const toProduct = (row: ProductOrmEntity): Product => ({
  id: row.id,
  name: row.name,
  description: row.description,
  priceInCents: row.priceInCents,
  stock: row.stock,
  imageUrl: row.imageUrl,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

@Injectable()
export class TypeOrmProductRepository implements ProductRepositoryPort {
  constructor(@Inject(DATA_SOURCE) private readonly dataSource: DataSource) {}

  async findAll(): Promise<Product[]> {
    const rows = await this.dataSource
      .getRepository(ProductOrmEntity)
      .find({ order: { createdAt: 'ASC' } });
    return rows.map(toProduct);
  }

  async findById(id: string): Promise<Product | null> {
    const row = await this.dataSource.getRepository(ProductOrmEntity).findOneBy({ id });
    return row ? toProduct(row) : null;
  }
}
