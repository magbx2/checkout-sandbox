import type { DomainError } from '../../../shared/domain/domain-error';
import { err, ok, type Result } from '../../../shared/rop/result';
import type { Delivery } from '../domain/delivery.entity';
import type { DeliveryRepositoryPort } from '../domain/delivery.repository.port';

export class GetDeliveryByIdUseCase {
  constructor(private readonly deliveries: DeliveryRepositoryPort) {}

  async execute(id: string): Promise<Result<Delivery, DomainError>> {
    const delivery = await this.deliveries.findById(id);
    if (!delivery) {
      return err({ kind: 'ValidationFailed', detail: `Delivery ${id} does not exist.` });
    }
    return ok(delivery);
  }
}
