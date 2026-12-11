import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { HttpResponse, http } from 'msw';
import { App } from '../../src/App';
import { paymentActions } from '../../src/store/slices/paymentSlice';
import { volatileCardSession } from '../../src/services/volatileCardSession';
import { server } from '../msw/server';
import { makeStore, transactionDetail, type TestStore } from '../helpers';

const API = 'http://localhost:3000/api/v1';

const readyCheckout = (): Record<string, unknown> => ({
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
    fees: {
      baseFeeInCents: 300000,
      deliveryFeeInCents: 800000,
      currency: 'COP',
      acceptanceToken: 'token',
      acceptancePermalink: 'https://terms',
    },
    termsAccepted: false,
  },
});

const renderApp = (store: TestStore, path: string): void => {
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>,
  );
};

describe('summary and status branches', () => {
  afterEach(() => volatileCardSession.clear());

  it('shows a payment error, disables Pagar and can go back to edit', async () => {
    volatileCardSession.set({
      cardToken: 'tok',
      cardBrand: 'VISA',
      cardLast4: '4242',
      installments: 1,
    });
    const store = makeStore(readyCheckout());
    store.dispatch(paymentActions.fail('Fondos insuficientes'));
    renderApp(store, '/checkout/summary');
    expect(await screen.findByRole('dialog', { name: 'Resumen del pago' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Fondos insuficientes');
    expect(screen.getByRole('button', { name: 'Pagar' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Volver a editar' }));
    expect(await screen.findByRole('dialog', { name: 'Tarjeta y entrega' })).toBeInTheDocument();
  });

  it('refreshes a pending transaction from the status screen', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/transactions/:id`, () => {
        calls += 1;
        return HttpResponse.json(
          transactionDetail({ status: calls <= 2 ? 'PENDING' : 'APPROVED' }),
        );
      }),
    );
    const store = makeStore();
    store.dispatch(
      paymentActions.setTransaction(
        transactionDetail({ status: 'PENDING', gatewayTransactionId: 'gateway-1' }),
      ),
    );
    renderApp(store, '/checkout/status');
    expect(await screen.findByText('Pago pendiente')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar estado' }));
    expect(await screen.findByText('Pago aprobado')).toBeInTheDocument();
  });

  it('renders the voided status without a retry action', async () => {
    const store = makeStore();
    store.dispatch(paymentActions.setTransaction(transactionDetail({ status: 'VOIDED' })));
    renderApp(store, '/checkout/status');
    expect(await screen.findByText('Pago anulado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar pago' })).not.toBeInTheDocument();
  });
});
