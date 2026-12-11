import type { DomainError } from '../../../shared/domain/domain-error';
import { err, ok, type Result } from '../../../shared/rop/result';
import type { Delivery } from '../../deliveries/domain/delivery.entity';
import type { DeliveryRepositoryPort } from '../../deliveries/domain/delivery.repository.port';
import type { PaymentGatewayPort } from '../../payments/domain/payment-gateway.port';
import type { Product } from '../../products/domain/product.entity';
import type { ProductRepositoryPort } from '../../products/domain/product.repository.port';
import type { Transaction } from '../domain/transaction.entity';
import type { TransactionRepositoryPort } from '../domain/transaction.repository.port';
import type { GatewayOutcome, TransactionFinalizerPort } from '../domain/transaction-finalizer.port';

export interface TransactionDetailView extends Transaction {
  product: Product | null;
  delivery: Delivery | null;
}

export class GetTransactionByIdUseCase {
  constructor(
    private readonly transactions: TransactionRepositoryPort,
    private readonly products: ProductRepositoryPort,
    private readonly deliveries: DeliveryRepositoryPort,
    private readonly gateway: PaymentGatewayPort,
    private readonly finalizer: TransactionFinalizerPort,
  ) {}

  async execute(id: string): Promise<Result<TransactionDetailView, DomainError>> {
    let transaction = await this.transactions.findById(id);
    if (!transaction) {
      return err({ kind: 'TransactionNotFound', detail: `Transaction ${id} does not exist.` });
    }

    if (transaction.status === 'PENDING' && transaction.gatewayTransactionId) {
      try {
        const gatewayResult = await this.gateway.getTransactionStatus(transaction.gatewayTransactionId);
        if (gatewayResult.status !== 'PENDING') {
          const outcome: GatewayOutcome = {
            status: gatewayResult.status,
            gatewayTransactionId: gatewayResult.gatewayTransactionId,
            statusMessage: gatewayResult.statusMessage,
            cardBrand: gatewayResult.cardBrand ?? transaction.cardBrand,
            cardLast4: gatewayResult.cardLast4 ?? transaction.cardLast4,
          };
          const finalized = await this.finalizer.finalize(transaction.id, outcome);
          if (finalized.ok) transaction = finalized.value;
        }
      } catch {
        return this.detail(transaction);
      }
    }

    return this.detail(transaction);
  }

  private async detail(transaction: Transaction): Promise<Result<TransactionDetailView, DomainError>> {
    const [product, delivery] = await Promise.all([
      this.products.findById(transaction.productId),
      this.deliveries.findByTransactionId(transaction.id),
    ]);
    return ok({ ...transaction, product, delivery });
  }
}
