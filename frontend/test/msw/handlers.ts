import { HttpResponse, http } from 'msw';
import type { ProductView, TransactionDetailView } from '../../src/types';

const API = 'http://localhost:3000/api/v1';

export const products: ProductView[] = [
  {
    id: 'a0000000-0000-4000-8000-000000000001',
    name: 'Audífonos Inalámbricos',
    description: 'Audífonos Bluetooth con cancelación de ruido.',
    priceInCents: 1000000,
    stock: 5,
    imageUrl: 'http://localhost:5173/images/products/audifonos.webp',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002',
    name: 'Cámara Web HD',
    description: 'Cámara web 1080p con micrófono integrado.',
    priceInCents: 2000000,
    stock: 0,
    imageUrl: 'http://localhost:5173/images/products/camara.webp',
  },
];

export const fees = {
  baseFeeInCents: 300000,
  deliveryFeeInCents: 800000,
  currency: 'COP' as const,
  acceptanceToken: 'fake_acceptance_token',
  acceptancePermalink: 'https://sandbox.payments.example/terminos-y-condiciones',
};

export const transactions = new Map<string, TransactionDetailView>();
let counter = 0;

export const resetMockState = (): void => {
  transactions.clear();
  counter = 0;
  products[0]!.stock = 5;
};

const totalFor = (quantity: number): number => 1000000 * quantity + fees.baseFeeInCents + fees.deliveryFeeInCents;

export const handlers = [
  http.get(`${API}/products`, () => HttpResponse.json({ data: products })),
  http.get(`${API}/products/:id`, ({ params }) => {
    const product = products.find((item) => item.id === params.id);
    return product
      ? HttpResponse.json(product)
      : HttpResponse.json(
          { type: 'about:blank', title: 'Not found', status: 404, detail: 'Product not found' },
          { status: 404 },
        );
  }),
  http.get(`${API}/config/fees`, () => HttpResponse.json(fees)),
  http.post(`${API}/transactions`, async ({ request }) => {
    const body = (await request.json()) as {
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
    };
    const product = products.find((item) => item.id === body.productId);
    if (!product) {
      return HttpResponse.json(
        { type: 'about:blank', title: 'Product not found', status: 404, detail: 'Product not found' },
        { status: 404 },
      );
    }
    if (body.quantity > product.stock) {
      return HttpResponse.json(
        {
          type: 'https://api.checkout.local/errors/insufficient-stock',
          title: 'Insufficient stock',
          status: 409,
          detail: 'Requested quantity exceeds available stock.',
          code: 'INSUFFICIENT_STOCK',
        },
        { status: 409 },
      );
    }
    counter += 1;
    const id = `tx-0000-4000-8000-${String(counter).padStart(12, '0')}`;
    const transaction: TransactionDetailView = {
      id,
      reference: `TX-20261211-${String(counter).padStart(6, '0')}`,
      productId: body.productId,
      customerId: 'c0000000-0000-4000-8000-000000000001',
      quantity: body.quantity,
      productAmountInCents: product.priceInCents * body.quantity,
      baseFeeInCents: fees.baseFeeInCents,
      deliveryFeeInCents: fees.deliveryFeeInCents,
      totalInCents: totalFor(body.quantity),
      currency: 'COP',
      status: 'PENDING',
      gatewayTransactionId: null,
      gatewayStatusMessage: null,
      cardBrand: null,
      cardLast4: null,
      delivery: null,
      createdAt: '2026-12-11T00:00:00.000Z',
      updatedAt: '2026-12-11T00:00:00.000Z',
    };
    transactions.set(id, transaction);
    return HttpResponse.json(transaction, {
      status: 201,
      headers: { Location: `/api/v1/transactions/${id}` },
    });
  }),
  http.post(`${API}/transactions/:id/payments`, async ({ request, params }) => {
    const transaction = transactions.get(String(params.id));
    if (!transaction) {
      return HttpResponse.json(
        { type: 'about:blank', title: 'Not found', status: 404, detail: 'Transaction not found' },
        { status: 404 },
      );
    }
    const body = (await request.json()) as {
      cardToken: string;
      installments: number;
      cardBrand?: 'VISA' | 'MASTERCARD';
      cardLast4?: string;
    };
    const status = body.cardToken.includes('declined')
      ? 'DECLINED'
      : body.cardToken.includes('pending')
        ? 'PENDING'
        : 'APPROVED';
    const updated: TransactionDetailView = {
      ...transaction,
      status,
      cardBrand: body.cardBrand ?? 'VISA',
      cardLast4: body.cardLast4 ?? '4242',
      gatewayTransactionId: `gateway-${transaction.id}`,
      delivery:
        status === 'APPROVED'
          ? {
              id: 'd0000000-0000-4000-8000-000000000001',
              transactionId: transaction.id,
              customerId: transaction.customerId,
              productId: transaction.productId,
              quantity: transaction.quantity,
              addressLine: 'Calle 123 #45-67',
              city: 'Bogotá',
              department: 'Cundinamarca',
              postalCode: '110111',
              contactPhone: '3001234567',
              status: 'PENDING_SHIPMENT',
              createdAt: '2026-12-11T00:00:00.000Z',
            }
          : null,
    };
    transactions.set(updated.id, updated);
    if (status === 'APPROVED') {
      const product = products.find((item) => item.id === updated.productId);
      if (product) product.stock -= updated.quantity;
    }
    return HttpResponse.json(updated);
  }),
  http.get(`${API}/transactions/:id`, ({ params }) => {
    const transaction = transactions.get(String(params.id));
    return transaction
      ? HttpResponse.json(transaction)
      : HttpResponse.json(
          { type: 'about:blank', title: 'Not found', status: 404, detail: 'Transaction not found' },
          { status: 404 },
        );
  }),
];
