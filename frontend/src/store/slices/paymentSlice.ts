import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { env } from '../../config/env';
import { ApiError, apiClient } from '../../services/apiClient';
import { volatileCardSession } from '../../services/volatileCardSession';
import { generateIdempotencyKey } from '../../utils/idempotency';
import { sleep } from '../../utils/sleep';
import type { DeliveryView, TransactionDetailView, TransactionStatus } from '../../types';
import type { RootState } from '../createStore';

export type PaymentStatus =
  | 'IDLE'
  | 'CREATING_TRANSACTION'
  | 'PROCESSING_PAYMENT'
  | 'PENDING'
  | 'APPROVED'
  | 'DECLINED'
  | 'ERROR'
  | 'VOIDED';

export interface PaymentState {
  idempotencyKey: string | null;
  transactionId: string | null;
  reference: string | null;
  status: PaymentStatus;
  productAmountInCents: number | null;
  baseFeeInCents: number | null;
  deliveryFeeInCents: number | null;
  totalInCents: number | null;
  cardBrand: 'VISA' | 'MASTERCARD' | null;
  cardLast4: string | null;
  gatewayStatusMessage: string | null;
  delivery: DeliveryView | null;
  errorMessage: string | null;
  isPolling: boolean;
  pollAttempts: number;
}

const initialState: PaymentState = {
  idempotencyKey: null,
  transactionId: null,
  reference: null,
  status: 'IDLE',
  productAmountInCents: null,
  baseFeeInCents: null,
  deliveryFeeInCents: null,
  totalInCents: null,
  cardBrand: null,
  cardLast4: null,
  gatewayStatusMessage: null,
  delivery: null,
  errorMessage: null,
  isPolling: false,
  pollAttempts: 0,
};

const errorMessage = (error: unknown): string => {
  if (error instanceof ApiError) return error.problem.detail;
  if (error instanceof Error) return error.message;
  return 'No fue posible procesar el pago.';
};

export const submitCheckoutPaymentThunk = createAsyncThunk<
  TransactionDetailView,
  void,
  { state: RootState; rejectValue: string }
>('payment/submit', async (_, { getState, dispatch, rejectWithValue }) => {
  const state = getState();
  const checkout = state.checkout;
  const card = volatileCardSession.get();

  if (!checkout.selectedProductId || !checkout.fees || !checkout.cardMeta) {
    const message = 'El resumen del pago está incompleto.';
    dispatch(paymentActions.fail(message));
    return rejectWithValue(message);
  }
  if (!card) {
    const message = 'La sesión de la tarjeta expiró. Ingresa los datos nuevamente.';
    dispatch(paymentActions.fail(message));
    return rejectWithValue(message);
  }

  const key = state.payment.idempotencyKey ?? generateIdempotencyKey();
  dispatch(paymentActions.resetPayment());
  dispatch(paymentActions.setIdempotencyKey(key));
  dispatch(paymentActions.setProcessing('CREATING_TRANSACTION'));

  try {
    const created = await apiClient.createTransaction(
      {
        productId: checkout.selectedProductId,
        quantity: checkout.quantity,
        customer: checkout.customer,
        delivery: checkout.delivery,
      },
      key,
    );
    dispatch(paymentActions.setTransaction(created.transaction));
    dispatch(paymentActions.setProcessing('PROCESSING_PAYMENT'));

    let detail = await apiClient.payTransaction(
      created.transaction.id,
      {
        cardToken: card.cardToken,
        acceptanceToken: checkout.fees.acceptanceToken,
        installments: checkout.cardMeta.installments,
        cardBrand: checkout.cardMeta.cardBrand,
        cardLast4: checkout.cardMeta.cardLast4,
      },
      key,
    );
    dispatch(paymentActions.setTransaction(detail));

    let attempts = 0;
    while (detail.status === 'PENDING' && attempts < env.pollMaxAttempts) {
      attempts += 1;
      dispatch(paymentActions.setPolling(true));
      await sleep(env.pollIntervalMs);
      detail = await apiClient.getTransactionById(detail.id);
      dispatch(paymentActions.setTransaction(detail));
    }

    if (detail.status !== 'PENDING') volatileCardSession.clear();
    return detail;
  } catch (error) {
    const message = errorMessage(error);
    dispatch(paymentActions.fail(message));
    return rejectWithValue(message);
  }
});

export const pollTransactionStatusThunk = createAsyncThunk<
  TransactionDetailView,
  string,
  { state: RootState; rejectValue: string }
>('payment/poll', async (transactionId, { getState, dispatch, rejectWithValue }) => {
  try {
    let detail = await apiClient.getTransactionById(transactionId);
    dispatch(paymentActions.setTransaction(detail));
    let attempts = getState().payment.pollAttempts;

    while (detail.status === 'PENDING' && attempts < env.pollMaxAttempts) {
      attempts += 1;
      dispatch(paymentActions.setPolling(true));
      await sleep(env.pollIntervalMs);
      detail = await apiClient.getTransactionById(transactionId);
      dispatch(paymentActions.setTransaction(detail));
    }
    return detail;
  } catch (error) {
    return rejectWithValue(errorMessage(error));
  }
});

export const reconcileCheckoutSessionThunk = createAsyncThunk<
  TransactionDetailView | null,
  void,
  { state: RootState; rejectValue: string }
>('payment/reconcile', async (_, { getState, dispatch, rejectWithValue }) => {
  const transactionId = getState().payment.transactionId;
  if (!transactionId) return null;
  try {
    return await dispatch(pollTransactionStatusThunk(transactionId)).unwrap();
  } catch (error) {
    return rejectWithValue(typeof error === 'string' ? error : errorMessage(error));
  }
});

const fromDetail = (state: PaymentState, detail: TransactionDetailView): void => {
  state.transactionId = detail.id;
  state.reference = detail.reference;
  state.status = detail.status as TransactionStatus;
  state.productAmountInCents = detail.productAmountInCents;
  state.baseFeeInCents = detail.baseFeeInCents;
  state.deliveryFeeInCents = detail.deliveryFeeInCents;
  state.totalInCents = detail.totalInCents;
  state.cardBrand = detail.cardBrand;
  state.cardLast4 = detail.cardLast4;
  state.gatewayStatusMessage = detail.gatewayStatusMessage;
  state.delivery = detail.delivery;
  state.errorMessage = null;
  state.isPolling = detail.status === 'PENDING';
  if (detail.status !== 'PENDING') state.pollAttempts = 0;
};

const paymentSlice = createSlice({
  name: 'payment',
  initialState,
  reducers: {
    ensureIdempotencyKey: (state) => {
      if (!state.idempotencyKey) state.idempotencyKey = generateIdempotencyKey();
    },
    setIdempotencyKey: (state, action: PayloadAction<string>) => {
      state.idempotencyKey = action.payload;
    },
    setProcessing: (state, action: PayloadAction<PaymentStatus>) => {
      state.status = action.payload;
      state.errorMessage = null;
    },
    setTransaction: (state, action: PayloadAction<TransactionDetailView>) => {
      fromDetail(state, action.payload);
    },
    setPolling: (state, action: PayloadAction<boolean>) => {
      state.isPolling = action.payload;
      if (action.payload) state.pollAttempts += 1;
    },
    fail: (state, action: PayloadAction<string>) => {
      state.status = 'ERROR';
      state.errorMessage = action.payload;
      state.isPolling = false;
    },
    resetPayment: () => initialState,
  },
});

export const paymentActions = paymentSlice.actions;
export const paymentReducer = paymentSlice.reducer;

export const selectPayment = (state: { payment: PaymentState }): PaymentState => state.payment;
export const selectIsProcessing = (state: { payment: PaymentState }): boolean =>
  state.payment.status === 'CREATING_TRANSACTION' || state.payment.status === 'PROCESSING_PAYMENT';
