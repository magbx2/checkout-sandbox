import { Module } from '@nestjs/common';
import { CUSTOMER_REPOSITORY } from '../../shared/tokens';
import { GetCustomerByIdUseCase } from './application/get-customer-by-id.use-case';
import type { CustomerRepositoryPort } from './domain/customer.repository.port';
import { CustomersController } from './interface/customers.controller';

@Module({
  controllers: [CustomersController],
  providers: [
    {
      provide: GetCustomerByIdUseCase,
      useFactory: (customers: CustomerRepositoryPort): GetCustomerByIdUseCase =>
        new GetCustomerByIdUseCase(customers),
      inject: [CUSTOMER_REPOSITORY],
    },
  ],
})
export class CustomersModule {}
