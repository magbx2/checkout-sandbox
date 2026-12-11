import type { Customer, CustomerUpsertInput } from './customer.entity';

export interface CustomerRepositoryPort {
  findById(id: string): Promise<Customer | null>;
  upsertByEmail(input: CustomerUpsertInput): Promise<Customer>;
}
