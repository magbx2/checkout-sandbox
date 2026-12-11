import { Inject, Injectable } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { DATA_SOURCE } from '../../../shared/tokens';
import type { Transaction } from '../domain/transaction.entity';
import type { TransactionRepositoryPort } from '../domain/transaction.repository.port';
import { TransactionOrmEntity } from './transaction.orm-entity';

export const toTransaction = (row: TransactionOrmEntity): Transaction => ({
  id: row.id,
  reference: row.reference,
  productId: row.productId,
  customerId: row.customerId,
  quantity: row.quantity,
  productAmountInCents: row.productAmountInCents,
  baseFeeInCents: row.baseFeeInCents,
  deliveryFeeInCents: row.deliveryFeeInCents,
  totalInCents: row.totalInCents,
  currency: row.currency,
  status: row.status,
  gatewayTransactionId: row.gatewayTransactionId,
  gatewayStatusMessage: row.gatewayStatusMessage,
  cardBrand: row.cardBrand,
  cardLast4: row.cardLast4,
  idempotencyKey: row.idempotencyKey,
  deliverySnapshot: row.deliverySnapshot,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

const toRow = (transaction: Transaction): TransactionOrmEntity => ({
  ...transaction,
});

@Injectable()
export class TypeOrmTransactionRepository implements TransactionRepositoryPort {
  constructor(@Inject(DATA_SOURCE) private readonly dataSource: DataSource) {}

  async findById(id: string): Promise<Transaction | null> {
    const row = await this.dataSource.getRepository(TransactionOrmEntity).findOneBy({ id });
    return row ? toTransaction(row) : null;
  }

  async findByReference(reference: string): Promise<Transaction | null> {
    const row = await this.dataSource.getRepository(TransactionOrmEntity).findOneBy({ reference });
    return row ? toTransaction(row) : null;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<Transaction | null> {
    const row = await this.dataSource
      .getRepository(TransactionOrmEntity)
      .findOneBy({ idempotencyKey });
    return row ? toTransaction(row) : null;
  }

  async create(transaction: Transaction): Promise<Transaction> {
    const repository = this.dataSource.getRepository(TransactionOrmEntity);
    const saved = await repository.save(repository.create(toRow(transaction)));
    return toTransaction(saved);
  }

  async update(transaction: Transaction): Promise<Transaction> {
    const repository = this.dataSource.getRepository(TransactionOrmEntity);
    const saved = await repository.save(repository.create(toRow(transaction)));
    return toTransaction(saved);
  }
}
