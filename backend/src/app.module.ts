import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CoreModule } from './core.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DeliveriesModule } from './modules/deliveries/deliveries.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ProductsModule } from './modules/products/products.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { PersistenceModule } from './shared/infrastructure/persistence/persistence.module';
import { HealthController } from './shared/interface/health.controller';

@Module({
  imports: [
    CoreModule,
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    PersistenceModule,
    ProductsModule,
    PaymentsModule,
    CustomersModule,
    DeliveriesModule,
    TransactionsModule,
    WebhooksModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
