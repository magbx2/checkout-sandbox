import { Module } from '@nestjs/common';
import type { AppConfig } from '../../config/env.config';
import type { ClockPort } from '../../shared/domain/clock.port';
import type { IdGeneratorPort } from '../../shared/domain/id-generator.port';
import {
  APP_CONFIG,
  CLOCK,
  CUSTOMER_REPOSITORY,
  DELIVERY_REPOSITORY,
  ID_GENERATOR,
  PAYMENT_GATEWAY,
  PRODUCT_REPOSITORY,
  TRANSACTION_FINALIZER,
  TRANSACTION_REPOSITORY,
} from '../../shared/tokens';
import type { CustomerRepositoryPort } from '../customers/domain/customer.repository.port';
import type { DeliveryRepositoryPort } from '../deliveries/domain/delivery.repository.port';
import { PaymentsModule } from '../payments/payments.module';
import type { PaymentGatewayPort } from '../payments/domain/payment-gateway.port';
import { IntegritySignatureService } from '../payments/domain/integrity-signature.service';
import type { ProductRepositoryPort } from '../products/domain/product.repository.port';
import { CreateTransactionUseCase } from './application/create-transaction.use-case';
import { GetTransactionByIdUseCase } from './application/get-transaction-by-id.use-case';
import { ProcessPaymentUseCase } from './application/process-payment.use-case';
import type { TransactionRepositoryPort } from './domain/transaction.repository.port';
import type { TransactionFinalizerPort } from './domain/transaction-finalizer.port';
import { TransactionsController } from './interface/transactions.controller';

@Module({
  imports: [PaymentsModule],
  controllers: [TransactionsController],
  providers: [
    {
      provide: CreateTransactionUseCase,
      useFactory: (
        products: ProductRepositoryPort,
        customers: CustomerRepositoryPort,
        transactions: TransactionRepositoryPort,
        clock: ClockPort,
        ids: IdGeneratorPort,
        config: AppConfig,
      ): CreateTransactionUseCase =>
        new CreateTransactionUseCase(products, customers, transactions, clock, ids, config),
      inject: [
        PRODUCT_REPOSITORY,
        CUSTOMER_REPOSITORY,
        TRANSACTION_REPOSITORY,
        CLOCK,
        ID_GENERATOR,
        APP_CONFIG,
      ],
    },
    {
      provide: ProcessPaymentUseCase,
      useFactory: (
        transactions: TransactionRepositoryPort,
        customers: CustomerRepositoryPort,
        gateway: PaymentGatewayPort,
        signatures: IntegritySignatureService,
        finalizer: TransactionFinalizerPort,
        config: AppConfig,
      ): ProcessPaymentUseCase =>
        new ProcessPaymentUseCase(transactions, customers, gateway, signatures, finalizer, config),
      inject: [
        TRANSACTION_REPOSITORY,
        CUSTOMER_REPOSITORY,
        PAYMENT_GATEWAY,
        IntegritySignatureService,
        TRANSACTION_FINALIZER,
        APP_CONFIG,
      ],
    },
    {
      provide: GetTransactionByIdUseCase,
      useFactory: (
        transactions: TransactionRepositoryPort,
        products: ProductRepositoryPort,
        deliveries: DeliveryRepositoryPort,
        gateway: PaymentGatewayPort,
        finalizer: TransactionFinalizerPort,
      ): GetTransactionByIdUseCase =>
        new GetTransactionByIdUseCase(transactions, products, deliveries, gateway, finalizer),
      inject: [
        TRANSACTION_REPOSITORY,
        PRODUCT_REPOSITORY,
        DELIVERY_REPOSITORY,
        PAYMENT_GATEWAY,
        TRANSACTION_FINALIZER,
      ],
    },
  ],
})
export class TransactionsModule {}
