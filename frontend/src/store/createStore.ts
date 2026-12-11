import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  FLUSH,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  REHYDRATE,
  persistReducer,
} from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import { checkoutReducer } from './slices/checkoutSlice';
import { paymentReducer } from './slices/paymentSlice';
import { productsReducer } from './slices/productsSlice';
import { uiReducer } from './slices/uiSlice';

const checkoutPersistConfig = {
  key: 'checkout',
  version: 1,
  storage,
  whitelist: [
    'currentStep',
    'selectedProductId',
    'quantity',
    'customer',
    'delivery',
    'cardMeta',
    'fees',
    'termsAccepted',
  ],
};

const paymentPersistConfig = {
  key: 'payment',
  version: 1,
  storage,
  whitelist: [
    'idempotencyKey',
    'transactionId',
    'reference',
    'status',
    'productAmountInCents',
    'baseFeeInCents',
    'deliveryFeeInCents',
    'totalInCents',
    'cardBrand',
    'cardLast4',
    'gatewayStatusMessage',
    'delivery',
    'errorMessage',
  ],
};

export const rootReducer = combineReducers({
  products: productsReducer,
  checkout: persistReducer(checkoutPersistConfig, checkoutReducer),
  payment: persistReducer(paymentPersistConfig, paymentReducer),
  ui: uiReducer,
});

export type RootState = ReturnType<typeof rootReducer>;

export type ConfiguredStore = ReturnType<typeof buildStore>;

export const createAppStore = (preloadedState?: Partial<RootState>): ConfiguredStore =>
  buildStore(preloadedState);

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
const buildStore = (preloadedState?: Partial<RootState>) =>
  configureStore({
    reducer: rootReducer,
    preloadedState: preloadedState as never,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: {
          ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        },
      }),
  });
