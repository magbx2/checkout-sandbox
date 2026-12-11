import type { DomainError } from '../../../shared/domain/domain-error';
import { err, ok, type Result } from '../../../shared/rop/result';
import type { Customer } from '../domain/customer.entity';
import type { CustomerRepositoryPort } from '../domain/customer.repository.port';

export class GetCustomerByIdUseCase {
  constructor(private readonly customers: CustomerRepositoryPort) {}

  async execute(id: string): Promise<Result<Customer, DomainError>> {
    const customer = await this.customers.findById(id);
    if (!customer) {
      return err({ kind: 'ValidationFailed', detail: `Customer ${id} does not exist.` });
    }
    return ok(customer);
  }
}
