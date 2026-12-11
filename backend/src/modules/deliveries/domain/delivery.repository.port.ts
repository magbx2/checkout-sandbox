import type { Delivery } from './delivery.entity';

export interface DeliveryRepositoryPort {
  findById(id: string): Promise<Delivery | null>;
  findByTransactionId(transactionId: string): Promise<Delivery | null>;
}
