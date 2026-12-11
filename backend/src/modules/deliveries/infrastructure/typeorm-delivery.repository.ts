import { Inject, Injectable } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { DATA_SOURCE } from '../../../shared/tokens';
import type { Delivery } from '../domain/delivery.entity';
import type { DeliveryRepositoryPort } from '../domain/delivery.repository.port';
import { DeliveryOrmEntity } from './delivery.orm-entity';

export const toDelivery = (row: DeliveryOrmEntity): Delivery => ({
  id: row.id,
  transactionId: row.transactionId,
  customerId: row.customerId,
  productId: row.productId,
  quantity: row.quantity,
  addressLine: row.addressLine,
  city: row.city,
  department: row.department,
  postalCode: row.postalCode,
  contactPhone: row.contactPhone,
  status: row.status,
  createdAt: row.createdAt,
});

@Injectable()
export class TypeOrmDeliveryRepository implements DeliveryRepositoryPort {
  constructor(@Inject(DATA_SOURCE) private readonly dataSource: DataSource) {}

  async findById(id: string): Promise<Delivery | null> {
    const row = await this.dataSource.getRepository(DeliveryOrmEntity).findOneBy({ id });
    return row ? toDelivery(row) : null;
  }

  async findByTransactionId(transactionId: string): Promise<Delivery | null> {
    const row = await this.dataSource
      .getRepository(DeliveryOrmEntity)
      .findOneBy({ transactionId });
    return row ? toDelivery(row) : null;
  }
}
