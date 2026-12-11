import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { unwrapOrThrow } from '../../../shared/interface/unwrap';
import { GetProductByIdUseCase } from '../application/get-product-by-id.use-case';
import { ListProductsUseCase } from '../application/list-products.use-case';
import type { Product } from '../domain/product.entity';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly listProducts: ListProductsUseCase,
    private readonly getProductById: GetProductByIdUseCase,
  ) {}

  @Get()
  @ApiOkResponse({ description: 'List of products' })
  async list(): Promise<{ data: Product[] }> {
    return { data: unwrapOrThrow(await this.listProducts.execute()) };
  }

  @Get(':id')
  @ApiOkResponse({ description: 'Product detail' })
  async detail(@Param('id', ParseUUIDPipe) id: string): Promise<Product> {
    return unwrapOrThrow(await this.getProductById.execute(id));
  }
}
