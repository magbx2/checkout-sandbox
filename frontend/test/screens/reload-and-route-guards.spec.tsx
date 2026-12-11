import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { HttpResponse, http } from 'msw';
import { persistStore } from 'redux-persist';
import { App } from '../../src/App';
import { createAppStore } from '../../src/store/createStore';
import { checkoutActions } from '../../src/store/slices/checkoutSlice';
import { paymentActions } from '../../src/store/slices/paymentSlice';
import { server } from '../msw/server';
import { makeStore, transactionDetail, type TestStore } from '../helpers';

const API = 'http://localhost:3000/api/v1';

const renderApp = (store: TestStore, path: string): void => {
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>,
  );
};

const readyCheckout = (extraProduct = false): Record<string, unknown> => ({
  checkout: {
    currentStep: 'SUMMARY',
    selectedProductId: 'a0000000-0000-4000-8000-000000000001',
    quantity: 1,
    customer: { fullName: 'Juan Pérez', email: 'juan@example.com', phone: '3001234567' },
    delivery: {
      addressLine: 'Calle 123 #45-67',
      city: 'Bogotá',
      department: 'Cundinamarca',
      postalCode: '110111',
      contactPhone: '3001234567',
    },
    cardMeta: { cardBrand: 'VISA', cardLast4: '4242', installments: 1 },
    fees: null,
    termsAccepted: false,
    ...(extraProduct ? {} : {}),
  },
});

describe('reload resilience and route guards', () => {
  it('redirects direct step access without prerequisites to the catalog', async () => {
    renderApp(makeStore(), '/checkout/details');
    expect(await screen.findByText('Tienda')).toBeInTheDocument();
  });

  it('redirects the summary without contact data to the details modal', async () => {
    const store = makeStore({
      checkout: {
        ...(readyCheckout().checkout as Record<string, unknown>),
        customer: { fullName: '', email: '', phone: '' },
        delivery: {
          addressLine: '',
          city: '',
          department: '',
          postalCode: '',
          contactPhone: '',
        },
      },
    });
    renderApp(store, '/checkout/summary');
    expect(await screen.findByRole('dialog', { name: 'Tarjeta y entrega' })).toBeInTheDocument();
  });

  it('returns to the details modal when the volatile token was lost on reload', async () => {
    const store = makeStore(readyCheckout());
    renderApp(store, '/checkout/summary');
    expect(await screen.findByRole('dialog', { name: 'Tarjeta y entrega' })).toBeInTheDocument();
  });

  it('reconciles a persisted PENDING transaction without a duplicate charge', async () => {
    server.use(
      http.get(`${API}/transactions/:id`, () =>
        HttpResponse.json(transactionDetail({ status: 'APPROVED' })),
      ),
    );
    const store = makeStore();
    store.dispatch(
      paymentActions.setTransaction(
        transactionDetail({ status: 'PENDING', gatewayTransactionId: 'gateway-1' }),
      ),
    );
    renderApp(store, '/checkout/status');
    expect(await screen.findByText('Pago aprobado')).toBeInTheDocument();
  });

  it('never persists PAN, CVC or card tokens', async () => {
    const store = createAppStore();
    const persistor = persistStore(store);
    store.dispatch(checkoutActions.selectProduct({ productId: 'a0000000-0000-4000-8000-000000000001', quantity: 1 }));
    store.dispatch(
      checkoutActions.setCardMeta({ cardBrand: 'VISA', cardLast4: '4242', installments: 1 }),
    );
    await persistor.flush();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const persisted = Object.keys(localStorage)
      .map((key) => localStorage.getItem(key))
      .join('|');
    expect(persisted).toContain('cardMeta');
    expect(persisted).not.toContain('4242424242424242');
    expect(persisted).not.toContain('cardToken');
    expect(persisted).not.toContain('cvc');
    persistor.pause();
  });
});
