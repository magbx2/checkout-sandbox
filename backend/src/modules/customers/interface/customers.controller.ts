import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { unwrapOrThrow } from '../../../shared/interface/unwrap';
import { GetCustomerByIdUseCase } from '../application/get-customer-by-id.use-case';
import type { Customer } from '../domain/customer.entity';

@ApiTags('Customers')
@Controller('customers')
export class CustomersController {
  constructor(private readonly getCustomerById: GetCustomerByIdUseCase) {}

  @Get(':id')
  @ApiOkResponse({ description: 'Customer representation' })
  async detail(@Param('id', ParseUUIDPipe) id: string): Promise<Customer> {
    return unwrapOrThrow(await this.getCustomerById.execute(id));
  }
}
