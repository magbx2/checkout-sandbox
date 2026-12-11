export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'ERROR' | 'VOIDED';

export const TRANSACTION_STATUSES: readonly TransactionStatus[] = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'ERROR',
  'VOIDED',
];

export interface DeliverySnapshot {
  addressLine: string;
  city: string;
  department: string;
  postalCode: string;
  contactPhone: string;
}

export interface Transaction {
  id: string;
  reference: string;
  productId: string;
  customerId: string;
  quantity: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: 'COP';
  status: TransactionStatus;
  gatewayTransactionId: string | null;
  gatewayStatusMessage: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
  idempotencyKey: string;
  deliverySnapshot: DeliverySnapshot;
  createdAt: Date;
  updatedAt: Date;
}
