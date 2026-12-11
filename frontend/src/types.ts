export interface ProductView {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  imageUrl: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FeeConfigView {
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  currency: 'COP';
  acceptanceToken: string;
  acceptancePermalink: string;
}

export interface DeliveryView {
  id: string;
  transactionId: string;
  customerId: string;
  productId: string;
  quantity: number;
  addressLine: string;
  city: string;
  department: string;
  postalCode: string;
  contactPhone: string;
  status: 'PENDING_SHIPMENT';
  createdAt: string;
}

export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'ERROR' | 'VOIDED';

export interface TransactionDetailView {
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
  cardBrand: 'VISA' | 'MASTERCARD' | null;
  cardLast4: string | null;
  product?: ProductView | null;
  delivery: DeliveryView | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  code?: string;
  errors?: Array<{ field: string; message: string }>;
}

export interface CreateTransactionPayload {
  productId: string;
  quantity: number;
  customer: { fullName: string; email: string; phone: string };
  delivery: {
    addressLine: string;
    city: string;
    department: string;
    postalCode: string;
    contactPhone: string;
  };
}

export interface PayTransactionPayload {
  cardToken: string;
  acceptanceToken: string;
  installments: number;
  cardBrand?: 'VISA' | 'MASTERCARD';
  cardLast4?: string;
}
