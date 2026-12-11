import type { AppConfig } from '../../../config/env.config';
import type { ClockPort } from '../../../shared/domain/clock.port';
import type { DomainError } from '../../../shared/domain/domain-error';
import type { IdGeneratorPort } from '../../../shared/domain/id-generator.port';
import { err, ok, type Result } from '../../../shared/rop/result';
import type { CustomerRepositoryPort } from '../../customers/domain/customer.repository.port';
import type { ProductRepositoryPort } from '../../products/domain/product.repository.port';
import type { DeliverySnapshot, Transaction } from '../domain/transaction.entity';
import type { TransactionRepositoryPort } from '../domain/transaction.repository.port';

export interface CreateTransactionCustomerInput {
  fullName: string;
  email: string;
  phone: string;
}

export interface CreateTransactionInput {
  productId: string;
  quantity: number;
  customer: CreateTransactionCustomerInput;
  delivery: DeliverySnapshot;
  idempotencyKey: string;
}

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error as { code?: string }).code === '23505';

export class CreateTransactionUseCase {
  constructor(
    private readonly products: ProductRepositoryPort,
    private readonly customers: CustomerRepositoryPort,
    private readonly transactions: TransactionRepositoryPort,
    private readonly clock: ClockPort,
    private readonly ids: IdGeneratorPort,
    private readonly config: AppConfig,
  ) {}

  async execute(input: CreateTransactionInput): Promise<Result<Transaction, DomainError>> {
    const key = input.idempotencyKey?.trim() ?? '';
    if (key.length < 8 || key.length > 100) {
      return err({
        kind: 'ValidationFailed',
        detail: 'The Idempotency-Key header must contain between 8 and 100 characters.',
      });
    }
    if (!Number.isInteger(input.quantity) || input.quantity < 1) {
      return err({ kind: 'InvalidQuantity', detail: 'Quantity must be an integer greater than or equal to 1.' });
    }

    const existing = await this.transactions.findByIdempotencyKey(key);
    if (existing) return ok(existing);

    const product = await this.products.findById(input.productId);
    if (!product) {
      return err({ kind: 'ProductNotFound', detail: `Product ${input.productId} does not exist.` });
    }
    if (input.quantity > product.stock) {
      return err({
        kind: 'InsufficientStock',
        detail: `Requested quantity ${input.quantity} exceeds available stock ${product.stock}.`,
      });
    }

    const customer = await this.customers.upsertByEmail({
      fullName: input.customer.fullName,
      email: input.customer.email.trim().toLowerCase(),
      phone: input.customer.phone,
    });

    const now = this.clock.now();
    const productAmountInCents = product.priceInCents * input.quantity;
    const transaction: Transaction = {
      id: this.ids.newId(),
      reference: this.ids.newReference(now),
      productId: product.id,
      customerId: customer.id,
      quantity: input.quantity,
      productAmountInCents,
      baseFeeInCents: this.config.baseFeeInCents,
      deliveryFeeInCents: this.config.deliveryFeeInCents,
      totalInCents: productAmountInCents + this.config.baseFeeInCents + this.config.deliveryFeeInCents,
      currency: 'COP',
      status: 'PENDING',
      gatewayTransactionId: null,
      gatewayStatusMessage: null,
      cardBrand: null,
      cardLast4: null,
      idempotencyKey: key,
      deliverySnapshot: input.delivery,
      createdAt: now,
      updatedAt: now,
    };

    try {
      return ok(await this.transactions.create(transaction));
    } catch (error) {
      if (isUniqueViolation(error)) {
        const duplicate = await this.transactions.findByIdempotencyKey(key);
        if (duplicate) return ok(duplicate);
      }
      throw error;
    }
  }
}
