import { Global, Inject, Module, type OnApplicationBootstrap } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { AppConfig } from '../../../config/env.config';
import { CUSTOMER_REPOSITORY, DELIVERY_REPOSITORY, PRODUCT_REPOSITORY, TRANSACTION_FINALIZER, TRANSACTION_REPOSITORY } from '../../tokens';
import { APP_CONFIG, DATA_SOURCE, ID_GENERATOR } from '../../tokens';
import type { IdGeneratorPort } from '../../domain/id-generator.port';
import { TypeOrmCustomerRepository } from '../../../modules/customers/infrastructure/typeorm-customer.repository';
import { TypeOrmDeliveryRepository } from '../../../modules/deliveries/infrastructure/typeorm-delivery.repository';
import { TypeOrmProductRepository } from '../../../modules/products/infrastructure/typeorm-product.repository';
import { TypeOrmTransactionFinalizerAdapter } from '../../../modules/transactions/infrastructure/typeorm-transaction-finalizer.adapter';
import { TypeOrmTransactionRepository } from '../../../modules/transactions/infrastructure/typeorm-transaction.repository';
import { buildDataSource } from './data-source';
import { ProductSeeder } from './seeds/product.seeder';

@Global()
@Module({
  providers: [
    {
      provide: DATA_SOURCE,
      useFactory: async (config: AppConfig): Promise<DataSource> => {
        const dataSource = buildDataSource(config);
        await dataSource.initialize();
        return dataSource;
      },
      inject: [APP_CONFIG],
    },
    {
      provide: PRODUCT_REPOSITORY,
      useFactory: (dataSource: DataSource): TypeOrmProductRepository =>
        new TypeOrmProductRepository(dataSource),
      inject: [DATA_SOURCE],
    },
    {
      provide: CUSTOMER_REPOSITORY,
      useFactory: (dataSource: DataSource): TypeOrmCustomerRepository =>
        new TypeOrmCustomerRepository(dataSource),
      inject: [DATA_SOURCE],
    },
    {
      provide: TRANSACTION_REPOSITORY,
      useFactory: (dataSource: DataSource): TypeOrmTransactionRepository =>
        new TypeOrmTransactionRepository(dataSource),
      inject: [DATA_SOURCE],
    },
    {
      provide: DELIVERY_REPOSITORY,
      useFactory: (dataSource: DataSource): TypeOrmDeliveryRepository =>
        new TypeOrmDeliveryRepository(dataSource),
      inject: [DATA_SOURCE],
    },
    {
      provide: TRANSACTION_FINALIZER,
      useFactory: (dataSource: DataSource, ids: IdGeneratorPort): TypeOrmTransactionFinalizerAdapter =>
        new TypeOrmTransactionFinalizerAdapter(dataSource, ids),
      inject: [DATA_SOURCE, ID_GENERATOR],
    },
    ProductSeeder,
  ],
  exports: [
    DATA_SOURCE,
    PRODUCT_REPOSITORY,
    CUSTOMER_REPOSITORY,
    TRANSACTION_REPOSITORY,
    DELIVERY_REPOSITORY,
    TRANSACTION_FINALIZER,
    ProductSeeder,
  ],
})
export class PersistenceModule implements OnApplicationBootstrap {
  constructor(
    @Inject(DATA_SOURCE) private readonly dataSource: DataSource,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(ProductSeeder) private readonly seeder: ProductSeeder,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.databaseMigrate) await this.dataSource.runMigrations();
    await this.seeder.seed();
  }
}
