export type DeliveryStatus = 'PENDING_SHIPMENT';

export interface Delivery {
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
  status: DeliveryStatus;
  createdAt: Date;
}
