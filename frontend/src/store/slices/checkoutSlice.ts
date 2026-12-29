import { createAsyncThunk, createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { apiClient } from '../../services/apiClient';
import { tokenizeCard, type CardInput } from '../../services/gatewayTokenizer';
import { volatileCardSession, type VolatileCardTokenPayload } from '../../services/volatileCardSession';
import type { FeeConfigView } from '../../types';

export type CheckoutStep = 'PRODUCT' | 'DETAILS' | 'SUMMARY' | 'STATUS';

export interface CustomerFormData {
  fullName: string;
  email: string;
  phone: string;
}

export interface DeliveryFormData {
  addressLine: string;
  city: string;
  department: string;
  postalCode: string;
  contactPhone: string;
}

export interface SafeCardMetadata {
  cardBrand: 'VISA' | 'MASTERCARD';
  cardLast4: string;
  installments: number;
}

export interface CheckoutState {
  currentStep: CheckoutStep;
  selectedProductId: string | null;
  quantity: number;
  customer: CustomerFormData;
  delivery: DeliveryFormData;
  cardMeta: SafeCardMetadata | null;
  fees: FeeConfigView | null;
  termsAccepted: boolean;
}

const emptyCustomer: CustomerFormData = { fullName: '', email: '', phone: '' };
const emptyDelivery: DeliveryFormData = {
  addressLine: '',
  city: '',
  department: '',
  postalCode: '',
  contactPhone: '',
};

const initialState: CheckoutState = {
  currentStep: 'PRODUCT',
  selectedProductId: null,
  quantity: 1,
  customer: emptyCustomer,
  delivery: emptyDelivery,
  cardMeta: null,
  fees: null,
  termsAccepted: false,
};

export const fetchFeeConfigThunk = createAsyncThunk<
  FeeConfigView,
  void,
  { rejectValue: string }
>('checkout/fetchFees', async (_, { rejectWithValue }) => {
  try {
    return await apiClient.getFeeConfig();
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'No fue posible cargar las tarifas.',
    );
  }
});

export interface TokenizeCardInput {
  card: CardInput;
  installments: number;
}

export const tokenizeCardThunk = createAsyncThunk<
  VolatileCardTokenPayload,
  TokenizeCardInput,
  { rejectValue: string }
>('checkout/tokenizeCard', async ({ card, installments }, { rejectWithValue }) => {
  try {
    const payload = await tokenizeCard(card, installments);
    volatileCardSession.set(payload);
    return payload;
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'No fue posible tokenizar la tarjeta.',
    );
  }
});

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState,
  reducers: {
    selectProduct: (state, action: PayloadAction<{ productId: string; quantity: number }>) => {
      state.selectedProductId = action.payload.productId;
      state.quantity = action.payload.quantity;
      state.fees = null;
      state.currentStep = 'DETAILS';
    },
    setQuantity: (state, action: PayloadAction<number>) => {
      state.quantity = Math.max(1, Math.floor(action.payload));
    },
    setCustomer: (state, action: PayloadAction<CustomerFormData>) => {
      state.customer = action.payload;
    },
    setDelivery: (state, action: PayloadAction<DeliveryFormData>) => {
      state.delivery = action.payload;
    },
    setCardMeta: (state, action: PayloadAction<SafeCardMetadata>) => {
      state.cardMeta = action.payload;
    },
    setTermsAccepted: (state, action: PayloadAction<boolean>) => {
      state.termsAccepted = action.payload;
    },
    setStep: (state, action: PayloadAction<CheckoutStep>) => {
      state.currentStep = action.payload;
    },
    prepareRetry: (state) => {
      state.currentStep = 'DETAILS';
      state.cardMeta = null;
      state.fees = null;
      state.termsAccepted = false;
    },
    resetCheckout: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFeeConfigThunk.fulfilled, (state, action) => {
        state.fees = action.payload;
      })
      .addCase(tokenizeCardThunk.fulfilled, (state, action) => {
        state.cardMeta = {
          cardBrand: action.payload.cardBrand,
          cardLast4: action.payload.cardLast4,
          installments: action.payload.installments,
        };
      });
  },
});

export const checkoutActions = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;

export const selectCheckout = (state: { checkout: CheckoutState }): CheckoutState => state.checkout;
export const selectSubtotal = (state: {
  checkout: CheckoutState;
  products: { items: import('../../types').ProductView[] };
}): number => {
  const product = state.products.items.find((item) => item.id === state.checkout.selectedProductId);
  return product ? product.priceInCents * state.checkout.quantity : 0;
};
const selectBaseFee = (state: { checkout: CheckoutState }): number =>
  state.checkout.fees?.baseFeeInCents ?? 0;
const selectDeliveryFee = (state: { checkout: CheckoutState }): number =>
  state.checkout.fees?.deliveryFeeInCents ?? 0;

export const selectFeeTotals = createSelector(
  [selectSubtotal, selectBaseFee, selectDeliveryFee],
  (
    subtotalInCents,
    baseFeeInCents,
    deliveryFeeInCents,
  ): {
    subtotalInCents: number;
    baseFeeInCents: number;
    deliveryFeeInCents: number;
    totalInCents: number;
  } => ({
    subtotalInCents,
    baseFeeInCents,
    deliveryFeeInCents,
    totalInCents: subtotalInCents + baseFeeInCents + deliveryFeeInCents,
  }),
);
export const selectMaskedCard = (state: { checkout: CheckoutState }): string | null =>
  state.checkout.cardMeta
    ? `${state.checkout.cardMeta.cardBrand} •••• ${state.checkout.cardMeta.cardLast4}`
    : null;
