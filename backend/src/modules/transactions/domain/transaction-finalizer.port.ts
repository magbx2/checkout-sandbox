import type { DomainError } from '../../../shared/domain/domain-error';
import type { Result } from '../../../shared/rop/result';
import type { Transaction, TransactionStatus } from './transaction.entity';

export interface GatewayOutcome {
  status: TransactionStatus;
  gatewayTransactionId: string | null;
  statusMessage: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
}

export interface TransactionFinalizerPort {
  finalize(transactionId: string, outcome: GatewayOutcome): Promise<Result<Transaction, DomainError>>;
}
