import type { TransactionStatus } from '../../transactions/domain/transaction.entity';

export interface AcceptanceTerms {
  acceptanceToken: string;
  acceptancePermalink: string;
}

export interface ChargeRequest {
  reference: string;
  amountInCents: number;
  currency: 'COP';
  customerEmail: string;
  acceptanceToken: string;
  cardToken: string;
  installments: number;
  integritySignature: string;
}

export interface GatewayTransactionResult {
  gatewayTransactionId: string;
  status: TransactionStatus;
  statusMessage: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
}

export interface PaymentGatewayPort {
  getMerchantAcceptanceToken(): Promise<AcceptanceTerms>;
  createCharge(request: ChargeRequest): Promise<GatewayTransactionResult>;
  getTransactionStatus(gatewayTransactionId: string): Promise<GatewayTransactionResult>;
  voidTransaction(gatewayTransactionId: string): Promise<void>;
}

export const isTerminalStatus = (status: TransactionStatus): boolean => status !== 'PENDING';
