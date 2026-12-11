import { configureStore } from '@reduxjs/toolkit';
import { checkoutReducer } from '../src/store/slices/checkoutSlice';
import { paymentReducer } from '../src/store/slices/paymentSlice';
import { productsReducer } from '../src/store/slices/productsSlice';
import { uiReducer } from '../src/store/slices/uiSlice';
import type { TransactionDetailView } from '../src/types';

export const makeStore = (preloadedState?: Record<string, unknown>) =>
  configureStore({
    reducer: {
      products: productsReducer,
      checkout: checkoutReducer,
      payment: paymentReducer,
      ui: uiReducer,
    },
    preloadedState: preloadedState as never,
  });

export type TestStore = ReturnType<typeof makeStore>;

export const transactionDetail = (
  overrides: Partial<TransactionDetailView> = {},
): TransactionDetailView => ({
  id: 'tx-0000-4000-8000-000000000001',
  reference: 'TX-20261211-000001',
  productId: 'a0000000-0000-4000-8000-000000000001',
  customerId: 'c0000000-0000-4000-8000-000000000001',
  quantity: 1,
  productAmountInCents: 1000000,
  baseFeeInCents: 300000,
  deliveryFeeInCents: 800000,
  totalInCents: 2100000,
  currency: 'COP',
  status: 'PENDING',
  gatewayTransactionId: null,
  gatewayStatusMessage: null,
  cardBrand: null,
  cardLast4: null,
  delivery: null,
  createdAt: '2026-12-11T00:00:00.000Z',
  updatedAt: '2026-12-11T00:00:00.000Z',
  ...overrides,
});
