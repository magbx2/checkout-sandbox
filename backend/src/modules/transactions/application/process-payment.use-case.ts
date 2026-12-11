import type { AppConfig } from '../../../config/env.config';
import type { DomainError } from '../../../shared/domain/domain-error';
import { err, ok, type Result } from '../../../shared/rop/result';
import type { CustomerRepositoryPort } from '../../customers/domain/customer.repository.port';
import type { PaymentGatewayPort } from '../../payments/domain/payment-gateway.port';
import type { IntegritySignatureService } from '../../payments/domain/integrity-signature.service';
import type { Transaction } from '../domain/transaction.entity';
import type { TransactionRepositoryPort } from '../domain/transaction.repository.port';
import type { GatewayOutcome, TransactionFinalizerPort } from '../domain/transaction-finalizer.port';

export interface ProcessPaymentInput {
  transactionId: string;
  cardToken: string;
  acceptanceToken: string;
  installments: number;
}

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export class ProcessPaymentUseCase {
  constructor(
    private readonly transactions: TransactionRepositoryPort,
    private readonly customers: CustomerRepositoryPort,
    private readonly gateway: PaymentGatewayPort,
    private readonly signatures: IntegritySignatureService,
    private readonly finalizer: TransactionFinalizerPort,
    private readonly config: AppConfig,
    private readonly sleep: (milliseconds: number) => Promise<void> = wait,
  ) {}

  async execute(input: ProcessPaymentInput): Promise<Result<Transaction, DomainError>> {
    if (!input.cardToken || input.cardToken.trim().length === 0) {
      return err({ kind: 'InvalidCardToken', detail: 'A payment gateway card token is required.' });
    }
    if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > 36) {
      return err({ kind: 'ValidationFailed', detail: 'Installments must be an integer between 1 and 36.' });
    }

    const transaction = await this.transactions.findById(input.transactionId);
    if (!transaction) {
      return err({ kind: 'TransactionNotFound', detail: `Transaction ${input.transactionId} does not exist.` });
    }
    if (transaction.status !== 'PENDING') return ok(transaction);

    const customer = await this.customers.findById(transaction.customerId);
    if (!customer) {
      return err({ kind: 'ValidationFailed', detail: `Customer ${transaction.customerId} does not exist.` });
    }

    const signature = this.signatures.sign(
      transaction.reference,
      transaction.totalInCents,
      transaction.currency,
    );

    let result;
    try {
      result = await this.gateway.createCharge({
        reference: transaction.reference,
        amountInCents: transaction.totalInCents,
        currency: transaction.currency,
        customerEmail: customer.email,
        acceptanceToken: input.acceptanceToken,
        cardToken: input.cardToken,
        installments: input.installments,
        integritySignature: signature,
      });

      let attempts = 0;
      while (result.status === 'PENDING' && attempts < this.config.gatewayPollMaxAttempts) {
        attempts += 1;
        await this.sleep(this.config.gatewayPollIntervalMs);
        result = await this.gateway.getTransactionStatus(result.gatewayTransactionId);
      }
    } catch {
      return err({
        kind: 'GatewayUnavailable',
        detail: 'The payment gateway could not be reached. The transaction remains pending.',
      });
    }

    const outcome: GatewayOutcome = {
      status: result.status,
      gatewayTransactionId: result.gatewayTransactionId,
      statusMessage: result.statusMessage,
      cardBrand: result.cardBrand,
      cardLast4: result.cardLast4,
    };
    const finalized = await this.finalizer.finalize(transaction.id, outcome);
    if (finalized.ok) return finalized;

    if (finalized.error.kind === 'InsufficientStockAtApproval' && result.gatewayTransactionId) {
      await this.gateway.voidTransaction(result.gatewayTransactionId).catch(() => undefined);
    }
    return finalized;
  }
}
