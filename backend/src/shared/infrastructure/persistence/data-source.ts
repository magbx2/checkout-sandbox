import 'reflect-metadata';
import { DataSource } from 'typeorm';
import type { AppConfig } from '../../../config/env.config';
import { loadConfig } from '../../../config/env.config';
import { CustomerOrmEntity } from '../../../modules/customers/infrastructure/customer.orm-entity';
import { DeliveryOrmEntity } from '../../../modules/deliveries/infrastructure/delivery.orm-entity';
import { ProductOrmEntity } from '../../../modules/products/infrastructure/product.orm-entity';
import { TransactionOrmEntity } from '../../../modules/transactions/infrastructure/transaction.orm-entity';
import { InitialSchema1700000000000 } from './migrations/1700000000000-InitialSchema';

export const ENTITIES = [
  ProductOrmEntity,
  CustomerOrmEntity,
  TransactionOrmEntity,
  DeliveryOrmEntity,
];

export const buildDataSource = (
  config: Pick<AppConfig, 'databaseUrl' | 'databaseLogging'>,
): DataSource =>
  new DataSource({
    type: 'postgres',
    url: config.databaseUrl,
    entities: ENTITIES,
    migrations: [InitialSchema1700000000000],
    migrationsTableName: 'migrations',
    synchronize: false,
    logging: config.databaseLogging,
  });

const defaultDataSource = buildDataSource(loadConfig());

export default defaultDataSource;
