import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { TypeOrmProductRepository } from '../../src/modules/products/infrastructure/typeorm-product.repository';
import { ENTITIES } from '../../src/shared/infrastructure/persistence/data-source';
import { ProductSeeder } from '../../src/shared/infrastructure/persistence/seeds/product.seeder';
import { config } from '../helpers';

const RUN = process.env.RUN_INTEGRATION_TESTS === 'true';
const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://checkout:checkout@localhost:5433/checkout_test';

(RUN ? describe : describe.skip)('Product persistence integration', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: DATABASE_URL,
      entities: ENTITIES,
      synchronize: true,
      dropSchema: true,
    });
    await dataSource.initialize();
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('seeds six products idempotently including low-stock and out-of-stock items', async () => {
    const seeder = new ProductSeeder(dataSource, config);
    await seeder.seed();
    await seeder.seed();

    const repository = new TypeOrmProductRepository(dataSource);
    const products = await repository.findAll();
    expect(products).toHaveLength(6);
    expect(products.some((item) => item.stock === 1)).toBe(true);
    expect(products.some((item) => item.stock === 0)).toBe(true);
  });

  it('finds products by id and returns null for unknown ids', async () => {
    const repository = new TypeOrmProductRepository(dataSource);
    const products = await repository.findAll();
    const first = products[0];
    expect(first).toBeDefined();
    if (!first) return;
    await expect(repository.findById(first.id)).resolves.toMatchObject({ id: first.id });
    await expect(repository.findById('a0000000-0000-4000-8000-000000000099')).resolves.toBeNull();
  });
});
