import { Module } from '@nestjs/common';
import { PRODUCT_REPOSITORY } from '../../shared/tokens';
import { GetProductByIdUseCase } from './application/get-product-by-id.use-case';
import { ListProductsUseCase } from './application/list-products.use-case';
import type { ProductRepositoryPort } from './domain/product.repository.port';
import { ProductsController } from './interface/products.controller';

@Module({
  controllers: [ProductsController],
  providers: [
    {
      provide: ListProductsUseCase,
      useFactory: (products: ProductRepositoryPort): ListProductsUseCase =>
        new ListProductsUseCase(products),
      inject: [PRODUCT_REPOSITORY],
    },
    {
      provide: GetProductByIdUseCase,
      useFactory: (products: ProductRepositoryPort): GetProductByIdUseCase =>
        new GetProductByIdUseCase(products),
      inject: [PRODUCT_REPOSITORY],
    },
  ],
})
export class ProductsModule {}
