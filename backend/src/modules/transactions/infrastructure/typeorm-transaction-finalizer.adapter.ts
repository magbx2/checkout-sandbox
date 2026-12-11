import { Inject, Injectable } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import type { DomainError } from '../../../shared/domain/domain-error';
import type { IdGeneratorPort } from '../../../shared/domain/id-generator.port';
import { err, ok, type Result } from '../../../shared/rop/result';
import { DATA_SOURCE, ID_GENERATOR } from '../../../shared/tokens';
import { DeliveryOrmEntity } from '../../deliveries/infrastructure/delivery.orm-entity';
import type { Transaction } from '../domain/transaction.entity';
import type { GatewayOutcome, TransactionFinalizerPort } from '../domain/transaction-finalizer.port';
import { TransactionOrmEntity } from './transaction.orm-entity';
import { toTransaction } from './typeorm-transaction.repository';

const STOCK_CONFLICT_MESSAGE = 'Insufficient stock at approval time';

@Injectable()
export class TypeOrmTransactionFinalizerAdapter implements TransactionFinalizerPort {
  constructor(
    @Inject(DATA_SOURCE) private readonly dataSource: DataSource,
    @Inject(ID_GENERATOR) private readonly ids: IdGeneratorPort,
  ) {}

  async finalize(
    transactionId: string,
    outcome: GatewayOutcome,
  ): Promise<Result<Transaction, DomainError>> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(TransactionOrmEntity);
      const transaction = await repository.findOne({
        where: { id: transactionId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!transaction) {
        return err({
          kind: 'TransactionNotFound',
          detail: `Transaction ${transactionId} does not exist.`,
        });
      }
      if (transaction.status !== 'PENDING') return ok(toTransaction(transaction));

      transaction.gatewayTransactionId = outcome.gatewayTransactionId ?? transaction.gatewayTransactionId;
      transaction.gatewayStatusMessage = outcome.statusMessage ?? transaction.gatewayStatusMessage;
      transaction.cardBrand = outcome.cardBrand ?? transaction.cardBrand;
      transaction.cardLast4 = outcome.cardLast4 ?? transaction.cardLast4;

      if (outcome.status === 'APPROVED') {
        const stockUpdated = await this.decrementStockIfAvailable(manager, transaction);
        if (!stockUpdated) {
          transaction.status = 'ERROR';
          transaction.gatewayStatusMessage = STOCK_CONFLICT_MESSAGE;
          await repository.save(transaction);
          return err({
            kind: 'InsufficientStockAtApproval',
            detail: `Stock for product ${transaction.productId} was exhausted during concurrent checkout.`,
          });
        }
        await this.createDeliveryIfMissing(manager, transaction);
        transaction.status = 'APPROVED';
      } else if (outcome.status !== 'PENDING') {
        transaction.status = outcome.status;
      }

      const saved = await repository.save(transaction);
      return ok(toTransaction(saved));
    });
  }

  private async decrementStockIfAvailable(
    manager: EntityManager,
    transaction: TransactionOrmEntity,
  ): Promise<boolean> {
    const result: unknown = await manager.query(
      'UPDATE products SET stock = stock - $1, updated_at = NOW() WHERE id = $2 AND stock >= $1 RETURNING id',
      [transaction.quantity, transaction.productId],
    );
    const rows =
      Array.isArray(result) && Array.isArray(result[0]) ? (result[0] as unknown[]) : result;
    return Array.isArray(rows) && rows.length === 1;
  }

  private async createDeliveryIfMissing(
    manager: EntityManager,
    transaction: TransactionOrmEntity,
  ): Promise<void> {
    const repository = manager.getRepository(DeliveryOrmEntity);
    const existing = await repository.findOneBy({ transactionId: transaction.id });
    if (existing) return;
    await repository.insert({
      id: this.ids.newId(),
      transactionId: transaction.id,
      customerId: transaction.customerId,
      productId: transaction.productId,
      quantity: transaction.quantity,
      addressLine: transaction.deliverySnapshot.addressLine,
      city: transaction.deliverySnapshot.city,
      department: transaction.deliverySnapshot.department,
      postalCode: transaction.deliverySnapshot.postalCode,
      contactPhone: transaction.deliverySnapshot.contactPhone,
      status: 'PENDING_SHIPMENT',
    });
  }
}
