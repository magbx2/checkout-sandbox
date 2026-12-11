import { Inject, Injectable } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { DATA_SOURCE } from '../../../shared/tokens';
import type { Customer, CustomerUpsertInput } from '../domain/customer.entity';
import type { CustomerRepositoryPort } from '../domain/customer.repository.port';
import { CustomerOrmEntity } from './customer.orm-entity';

export const toCustomer = (row: CustomerOrmEntity): Customer => ({
  id: row.id,
  fullName: row.fullName,
  email: row.email,
  phone: row.phone,
  createdAt: row.createdAt,
});

@Injectable()
export class TypeOrmCustomerRepository implements CustomerRepositoryPort {
  constructor(@Inject(DATA_SOURCE) private readonly dataSource: DataSource) {}

  async findById(id: string): Promise<Customer | null> {
    const row = await this.dataSource.getRepository(CustomerOrmEntity).findOneBy({ id });
    return row ? toCustomer(row) : null;
  }

  async upsertByEmail(input: CustomerUpsertInput): Promise<Customer> {
    const repository = this.dataSource.getRepository(CustomerOrmEntity);
    const email = input.email.trim().toLowerCase();
    const existing = await repository.findOneBy({ email });
    if (existing) {
      existing.fullName = input.fullName;
      existing.phone = input.phone;
      return toCustomer(await repository.save(existing));
    }

    try {
      const created = await repository.save(
        repository.create({
          id: crypto.randomUUID(),
          fullName: input.fullName,
          email,
          phone: input.phone,
        }),
      );
      return toCustomer(created);
    } catch {
      const concurrent = await repository.findOneBy({ email });
      if (!concurrent) throw new Error('Customer upsert failed');
      return toCustomer(concurrent);
    }
  }
}
