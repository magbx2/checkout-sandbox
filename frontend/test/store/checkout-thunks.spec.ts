import { HttpResponse, http } from 'msw';
import {
  checkoutActions,
  fetchFeeConfigThunk,
  tokenizeCardThunk,
} from '../../src/store/slices/checkoutSlice';
import {
  paymentActions,
  pollTransactionStatusThunk,
  reconcileCheckoutSessionThunk,
  submitCheckoutPaymentThunk,
} from '../../src/store/slices/paymentSlice';
import { fetchProductsThunk } from '../../src/store/slices/productsSlice';
import { volatileCardSession } from '../../src/services/volatileCardSession';
import { server } from '../msw/server';
import { products } from '../msw/handlers';
import { makeStore, transactionDetail, type TestStore } from '../helpers';

const API = 'http://localhost:3000/api/v1';

const card = {
  number: '4242 4242 4242 4242',
  holder: 'Juan Pérez',
  expiry: '12/30',
  cvc: '123',
};

const prepareCheckout = async (store: TestStore): Promise<void> => {
  store.dispatch(checkoutActions.selectProduct({ productId: products[0]!.id, quantity: 1 }));
  store.dispatch(
    checkoutActions.setCustomer({
      fullName: 'Juan Pérez',
      email: 'juan@example.com',
      phone: '3001234567',
    }),
  );
  store.dispatch(
    checkoutActions.setDelivery({
      addressLine: 'Calle 123 #45-67',
      city: 'Bogotá',
      department: 'Cundinamarca',
      postalCode: '110111',
      contactPhone: '3001234567',
    }),
  );
  await store.dispatch(fetchFeeConfigThunk()).unwrap();
  await store.dispatch(tokenizeCardThunk({ card, installments: 1 })).unwrap();
  store.dispatch(checkoutActions.setTermsAccepted(true));
};

describe('catalog and fee thunks', () => {
  it('fetches products and fees', async () => {
    const store = makeStore();
    const items = await store.dispatch(fetchProductsThunk()).unwrap();
    expect(items).toHaveLength(2);
    const fees = await store.dispatch(fetchFeeConfigThunk()).unwrap();
    expect(fees).toMatchObject({ baseFeeInCents: 300000, currency: 'COP' });
  });

  it('rejects catalog failures', async () => {
    server.use(
      http.get(`${API}/products`, () =>
        HttpResponse.json(
          { type: 'about:blank', title: 'Down', status: 503, detail: 'Catálogo no disponible' },
          { status: 503 },
        ),
      ),
    );
    const store = makeStore();
    const result = await store.dispatch(fetchProductsThunk());
    expect(fetchProductsThunk.rejected.match(result)).toBe(true);
    if (fetchProductsThunk.rejected.match(result)) {
      expect(result.payload).toBe('Catálogo no disponible');
    }
  });
});

describe('tokenization thunk', () => {
  it('stores only safe metadata in the volatile session', async () => {
    const store = makeStore();
    const payload = await store.dispatch(tokenizeCardThunk({ card, installments: 3 })).unwrap();
    expect(payload).toMatchObject({ cardBrand: 'VISA', cardLast4: '4242', installments: 3 });
    expect(volatileCardSession.get()?.cardToken).toBeTruthy();
    expect(store.getState().checkout.cardMeta).toEqual({
      cardBrand: 'VISA',
      cardLast4: '4242',
      installments: 3,
    });
  });
});

describe('submitCheckoutPaymentThunk', () => {
  it('creates the transaction, pays it and reaches APPROVED', async () => {
    const store = makeStore();
    await prepareCheckout(store);
    const detail = await store.dispatch(submitCheckoutPaymentThunk()).unwrap();
    expect(detail.status).toBe('APPROVED');
    expect(detail.delivery?.status).toBe('PENDING_SHIPMENT');
    expect(store.getState().payment).toMatchObject({
      status: 'APPROVED',
      transactionId: detail.id,
      totalInCents: 2100000,
    });
    expect(volatileCardSession.get()).toBeNull();
  });

  it('keeps the declined status for rejected cards', async () => {
    const store = makeStore();
    await prepareCheckout(store);
    volatileCardSession.set({
      cardToken: 'tok_test_declined_0002',
      cardBrand: 'VISA',
      cardLast4: '0002',
      installments: 1,
    });
    const detail = await store.dispatch(submitCheckoutPaymentThunk()).unwrap();
    expect(detail.status).toBe('DECLINED');
    expect(detail.delivery).toBeNull();
  });

  it('exposes Problem Details when stock is exhausted', async () => {
    server.use(
      http.post(`${API}/transactions`, () =>
        HttpResponse.json(
          {
            type: 'https://api.checkout.local/errors/insufficient-stock',
            title: 'Insufficient stock',
            status: 409,
            detail: 'Requested quantity exceeds available stock.',
            code: 'INSUFFICIENT_STOCK',
          },
          { status: 409 },
        ),
      ),
    );
    const store = makeStore();
    await prepareCheckout(store);
    const result = await store.dispatch(submitCheckoutPaymentThunk());
    expect(submitCheckoutPaymentThunk.rejected.match(result)).toBe(true);
    if (submitCheckoutPaymentThunk.rejected.match(result)) {
      expect(result.payload).toBe('Requested quantity exceeds available stock.');
    }
    expect(store.getState().payment.status).toBe('ERROR');
  });

  it('fails when the volatile session is empty', async () => {
    const store = makeStore();
    await prepareCheckout(store);
    volatileCardSession.clear();
    const result = await store.dispatch(submitCheckoutPaymentThunk());
    expect(submitCheckoutPaymentThunk.rejected.match(result)).toBe(true);
  });

  it('polls pending payments until they resolve', async () => {
    const pending = transactionDetail({ status: 'PENDING', gatewayTransactionId: 'gateway-1' });
    server.use(
      http.post(`${API}/transactions/:id/payments`, () => HttpResponse.json(pending)),
      http.get(`${API}/transactions/:id`, () =>
        HttpResponse.json(transactionDetail({ status: 'APPROVED' })),
      ),
    );
    const store = makeStore();
    await prepareCheckout(store);
    const detail = await store.dispatch(submitCheckoutPaymentThunk()).unwrap();
    expect(detail.status).toBe('APPROVED');
    expect(store.getState().payment.pollAttempts).toBe(0);
  });
});

describe('polling and reconciliation thunks', () => {
  it('polls an existing transaction', async () => {
    server.use(
      http.get(`${API}/transactions/:id`, () =>
        HttpResponse.json(transactionDetail({ status: 'APPROVED' })),
      ),
    );
    const store = makeStore();
    const detail = await store.dispatch(pollTransactionStatusThunk('tx-1')).unwrap();
    expect(detail.status).toBe('APPROVED');
  });

  it('returns null when there is nothing to reconcile', async () => {
    const store = makeStore();
    await expect(store.dispatch(reconcileCheckoutSessionThunk()).unwrap()).resolves.toBeNull();
  });

  it('reconciles a persisted pending transaction', async () => {
    server.use(
      http.get(`${API}/transactions/:id`, () =>
        HttpResponse.json(transactionDetail({ status: 'PENDING' })),
      ),
    );
    const store = makeStore();
    store.dispatch(paymentActions.setTransaction(transactionDetail({ status: 'PENDING' })));
    const detail = await store.dispatch(reconcileCheckoutSessionThunk()).unwrap();
    expect(detail?.status).toBe('PENDING');
    expect(store.getState().payment.transactionId).toBe(transactionDetail().id);
  });

  it('surfaces polling errors', async () => {
    server.use(
      http.get(`${API}/transactions/:id`, () =>
        HttpResponse.json(
          { type: 'about:blank', title: 'Down', status: 503, detail: 'No disponible' },
          { status: 503 },
        ),
      ),
    );
    const store = makeStore();
    const result = await store.dispatch(pollTransactionStatusThunk('tx-1'));
    expect(pollTransactionStatusThunk.rejected.match(result)).toBe(true);
  });
});
