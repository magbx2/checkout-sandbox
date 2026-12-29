import { checkoutActions, checkoutReducer, selectFeeTotals, selectMaskedCard, selectSubtotal, tokenizeCardThunk } from '../../src/store/slices/checkoutSlice';
import {
  paymentActions,
  paymentReducer,
  selectIsProcessing,
} from '../../src/store/slices/paymentSlice';
import { fetchProductsThunk, productsReducer, selectProductById } from '../../src/store/slices/productsSlice';
import { uiActions, uiReducer } from '../../src/store/slices/uiSlice';
import { volatileCardSession } from '../../src/services/volatileCardSession';
import { formatCopFromCents } from '../../src/utils/currency';
import { generateIdempotencyKey } from '../../src/utils/idempotency';
import { products } from '../msw/handlers';
import { makeStore, transactionDetail } from '../helpers';

describe('utilities', () => {
  it('formats integer COP centavos without floating point drift', () => {
    expect(formatCopFromCents(19990000)).toMatch(/199\.900/);
    expect(formatCopFromCents(300000)).toMatch(/3\.000/);
  });

  it('generates unique idempotency keys', () => {
    const first = generateIdempotencyKey();
    const second = generateIdempotencyKey();
    expect(first.length).toBeGreaterThan(8);
    expect(first).not.toBe(second);
  });

  it('falls back to a local key when randomUUID is unavailable', () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    expect(generateIdempotencyKey()).toMatch(/^idem-/);
    Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
  });

  it('stores card tokens only in the volatile session', () => {
    volatileCardSession.set({
      cardToken: 'tok',
      cardBrand: 'VISA',
      cardLast4: '4242',
      installments: 1,
    });
    expect(volatileCardSession.hasToken()).toBe(true);
    expect(volatileCardSession.get()?.cardToken).toBe('tok');
    volatileCardSession.clear();
    expect(volatileCardSession.get()).toBeNull();
  });
});

describe('products slice', () => {
  it('tracks loading, success and failure', () => {
    let state = productsReducer(undefined, { type: 'init' });
    state = productsReducer(state, fetchProductsThunk.pending('request-1'));
    expect(state.status).toBe('loading');
    state = productsReducer(
      state,
      fetchProductsThunk.fulfilled(products.map((item) => ({ ...item })), 'request-1'),
    );
    expect(state.status).toBe('succeeded');
    expect(state.items).toHaveLength(2);
    state = productsReducer(
      state,
      fetchProductsThunk.rejected(null, 'request-2', undefined, 'offline'),
    );
    expect(state.status).toBe('failed');
    expect(state.error).toBe('offline');
    const fallback = productsReducer(
      productsReducer(undefined, { type: 'init' }),
      fetchProductsThunk.rejected(null, 'request-3', undefined, undefined),
    );
    expect(fallback.error).toBe('No fue posible cargar el catálogo.');
    expect(selectProductById(products[0]!.id)({ products: state })?.name).toBe(
      products[0]!.name,
    );
    expect(selectProductById(null)({ products: state })).toBeNull();
    expect(selectProductById('missing')({ products: state })).toBeNull();
  });
});

describe('checkout slice', () => {
  it('selects products, clamps quantities and edits the draft', () => {
    let state = checkoutReducer(undefined, { type: 'init' });
    state = checkoutReducer(
      { ...state, fees: { baseFeeInCents: 1, deliveryFeeInCents: 1, currency: 'COP', acceptanceToken: 'old', acceptancePermalink: 'https://terms' } },
      checkoutActions.selectProduct({ productId: 'p1', quantity: 3 }),
    );
    expect(state.currentStep).toBe('DETAILS');
    expect(state.quantity).toBe(3);
    expect(state.fees).toBeNull();
    state = checkoutReducer(state, checkoutActions.setQuantity(0));
    expect(state.quantity).toBe(1);
    state = checkoutReducer(state, checkoutActions.setQuantity(2.9));
    expect(state.quantity).toBe(2);
    state = checkoutReducer(
      state,
      checkoutActions.setCustomer({ fullName: 'Juan', email: 'juan@example.com', phone: '3001234567' }),
    );
    state = checkoutReducer(
      state,
      checkoutActions.setDelivery({
        addressLine: 'Calle 123',
        city: 'Bogotá',
        department: 'Cundinamarca',
        postalCode: '110111',
        contactPhone: '3001234567',
      }),
    );
    state = checkoutReducer(
      state,
      checkoutActions.setCardMeta({ cardBrand: 'VISA', cardLast4: '4242', installments: 1 }),
    );
    state = checkoutReducer(state, checkoutActions.setTermsAccepted(true));
    expect(selectMaskedCard({ checkout: state })).toBe('VISA •••• 4242');
    state = checkoutReducer(
      { ...state, fees: { baseFeeInCents: 1, deliveryFeeInCents: 1, currency: 'COP', acceptanceToken: 'old', acceptancePermalink: 'https://terms' } },
      checkoutActions.prepareRetry(),
    );
    expect(state).toMatchObject({
      currentStep: 'DETAILS',
      cardMeta: null,
      fees: null,
      termsAccepted: false,
    });
    state = checkoutReducer(state, checkoutActions.setStep('STATUS'));
    expect(state.currentStep).toBe('STATUS');
    expect(checkoutReducer(state, checkoutActions.resetCheckout())).toMatchObject({
      currentStep: 'PRODUCT',
      selectedProductId: null,
    });
  });

  it('stores tokenization metadata without card data', () => {
    const payload = {
      cardToken: 'tok',
      cardBrand: 'VISA' as const,
      cardLast4: '4242',
      installments: 3,
    };
    const state = checkoutReducer(
      undefined,
      tokenizeCardThunk.fulfilled(payload, 'request', {
        card: { number: '4242424242424242', holder: 'Juan', expiry: '12/30', cvc: '123' },
        installments: 3,
      }),
    );
    expect(state.cardMeta).toEqual({ cardBrand: 'VISA', cardLast4: '4242', installments: 3 });
    expect(JSON.stringify(state)).not.toContain('4242424242424242');
  });

  it('computes subtotal, fees and total', () => {
    const state = makeStore({ products: { items: products.map((item) => ({ ...item })), status: 'succeeded', error: null } }).getState();
    const withDraft = {
      ...state,
      checkout: {
        ...state.checkout,
        selectedProductId: products[0]!.id,
        quantity: 2,
        fees: {
          baseFeeInCents: 300000,
          deliveryFeeInCents: 800000,
          currency: 'COP' as const,
          acceptanceToken: 'token',
          acceptancePermalink: 'https://terms',
        },
      },
    };
    expect(selectSubtotal(withDraft)).toBe(2000000);
    const totals = selectFeeTotals(withDraft);
    expect(totals).toEqual({
      subtotalInCents: 2000000,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 800000,
      totalInCents: 3100000,
    });
    expect(selectFeeTotals(withDraft)).toBe(totals);
    expect(selectMaskedCard(withDraft)).toBeNull();
    const empty = {
      ...state,
      checkout: {
        ...state.checkout,
        selectedProductId: null,
        fees: null,
      },
    };
    expect(selectFeeTotals(empty)).toEqual({
      subtotalInCents: 0,
      baseFeeInCents: 0,
      deliveryFeeInCents: 0,
      totalInCents: 0,
    });
  });
});

describe('payment and ui slices', () => {
  it('tracks the payment lifecycle', () => {
    let state = paymentReducer(undefined, { type: 'init' });
    state = paymentReducer(state, paymentActions.ensureIdempotencyKey());
    expect(state.idempotencyKey).toBeTruthy();
    const key = state.idempotencyKey;
    state = paymentReducer(state, paymentActions.ensureIdempotencyKey());
    expect(state.idempotencyKey).toBe(key);
    state = paymentReducer(state, paymentActions.setProcessing('CREATING_TRANSACTION'));
    expect(selectIsProcessing({ payment: state })).toBe(true);
    state = paymentReducer(
      state,
      paymentActions.setTransaction(transactionDetail({ status: 'APPROVED', totalInCents: 2100000 })),
    );
    expect(state).toMatchObject({ status: 'APPROVED', transactionId: transactionDetail().id });
    state = paymentReducer(state, paymentActions.setPolling(true));
    expect(state.pollAttempts).toBe(1);
    state = paymentReducer(state, paymentActions.fail('declined'));
    expect(state).toMatchObject({ status: 'ERROR', errorMessage: 'declined' });
    expect(paymentReducer(state, paymentActions.resetPayment()).status).toBe('IDLE');
  });

  it('tracks modal and banner UI state', () => {
    let state = uiReducer(undefined, { type: 'init' });
    state = uiReducer(state, uiActions.openDetailsModal());
    state = uiReducer(state, uiActions.openSummaryBackdrop());
    state = uiReducer(state, uiActions.setBannerError('boom'));
    expect(state).toMatchObject({
      isDetailsModalOpen: true,
      isSummaryBackdropOpen: true,
      globalBannerError: 'boom',
    });
    state = uiReducer(state, uiActions.closeDetailsModal());
    state = uiReducer(state, uiActions.closeSummaryBackdrop());
    state = uiReducer(state, uiActions.setBannerError(null));
    expect(state).toEqual({
      isDetailsModalOpen: false,
      isSummaryBackdropOpen: false,
      globalBannerError: null,
    });
  });
});
