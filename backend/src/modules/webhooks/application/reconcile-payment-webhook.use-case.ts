import type { DomainError } from '../../../shared/domain/domain-error';
import { err, ok, type Result } from '../../../shared/rop/result';
import type { TransactionStatus } from '../../transactions/domain/transaction.entity';
import type { TransactionRepositoryPort } from '../../transactions/domain/transaction.repository.port';
import type { TransactionFinalizerPort } from '../../transactions/domain/transaction-finalizer.port';
import type { WebhookPayload } from '../domain/webhook-signature-verifier.service';
import type { WebhookSignatureVerifierService } from '../domain/webhook-signature-verifier.service';

const STATUSES: readonly TransactionStatus[] = ['PENDING', 'APPROVED', 'DECLINED', 'ERROR', 'VOIDED'];

const toStatus = (value: string): TransactionStatus | null =>
  STATUSES.find((status) => status === value) ?? null;

export interface WebhookAcknowledgement {
  received: boolean;
}

export class ReconcilePaymentWebhookUseCase {
  constructor(
    private readonly verifier: WebhookSignatureVerifierService,
    private readonly transactions: TransactionRepositoryPort,
    private readonly finalizer: TransactionFinalizerPort,
  ) {}

  async execute(
    payload: WebhookPayload,
    headerChecksum?: string,
  ): Promise<Result<WebhookAcknowledgement, DomainError>> {
    if (!this.verifier.verify(payload, headerChecksum)) {
      return err({ kind: 'InvalidWebhookSignature', detail: 'The webhook signature is invalid.' });
    }

    const eventTransaction = payload.data?.transaction;
    if (!eventTransaction?.reference) {
      return err({ kind: 'ValidationFailed', detail: 'The webhook payload is malformed.' });
    }

    const status = toStatus(eventTransaction.status);
    if (!status) {
      return err({ kind: 'ValidationFailed', detail: 'The webhook transaction status is unknown.' });
    }

    const transaction = await this.transactions.findByReference(eventTransaction.reference);
    if (!transaction) return ok({ received: true });

    await this.finalizer.finalize(transaction.id, {
      status,
      gatewayTransactionId: eventTransaction.id,
      statusMessage: eventTransaction.status_message ?? null,
      cardBrand: transaction.cardBrand,
      cardLast4: transaction.cardLast4,
    });
    return ok({ received: true });
  }
}
