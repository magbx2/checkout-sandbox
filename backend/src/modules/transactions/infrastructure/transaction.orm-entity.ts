import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { DeliverySnapshot, TransactionStatus } from '../domain/transaction.entity';

@Entity('transactions')
export class TransactionOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  reference!: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ type: 'integer' })
  quantity!: number;

  @Column({ name: 'product_amount_in_cents', type: 'integer' })
  productAmountInCents!: number;

  @Column({ name: 'base_fee_in_cents', type: 'integer' })
  baseFeeInCents!: number;

  @Column({ name: 'delivery_fee_in_cents', type: 'integer' })
  deliveryFeeInCents!: number;

  @Column({ name: 'total_in_cents', type: 'integer' })
  totalInCents!: number;

  @Column({ type: 'varchar', length: 3, default: 'COP' })
  currency!: 'COP';

  @Column({ type: 'varchar', length: 20 })
  status!: TransactionStatus;

  @Column({ name: 'gateway_transaction_id', type: 'varchar', length: 100, nullable: true })
  gatewayTransactionId!: string | null;

  @Column({ name: 'gateway_status_message', type: 'text', nullable: true })
  gatewayStatusMessage!: string | null;

  @Column({ name: 'card_brand', type: 'varchar', length: 20, nullable: true })
  cardBrand!: string | null;

  @Column({ name: 'card_last4', type: 'varchar', length: 4, nullable: true })
  cardLast4!: string | null;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 100, unique: true })
  idempotencyKey!: string;

  @Column({ name: 'delivery_snapshot', type: 'jsonb' })
  deliverySnapshot!: DeliverySnapshot;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
