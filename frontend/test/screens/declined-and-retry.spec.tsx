import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../../src/App';
import { makeStore, type TestStore } from '../helpers';

const renderApp = (store: TestStore): void => {
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    </Provider>,
  );
};

describe('declined payment recovery', () => {
  it('shows the declined status and retries with prefilled contact data and a new key', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    renderApp(store);

    await user.click(
      (await screen.findAllByRole('button', { name: 'Pagar con tarjeta de crédito' }))[0] as HTMLElement,
    );
    await user.type(screen.getByLabelText('Número de tarjeta'), '4000000000000002');
    await user.type(screen.getByLabelText('Titular de la tarjeta'), 'Juan Pérez');
    await user.type(screen.getByLabelText('Vencimiento (MM/AA)'), '12/30');
    await user.type(screen.getByLabelText('CVC'), '123');
    await user.type(screen.getByLabelText('Nombre completo'), 'Juan Pérez');
    await user.type(screen.getByLabelText('Correo electrónico'), 'juan@example.com');
    await user.type(screen.getByLabelText('Celular'), '3001234567');
    await user.type(screen.getByLabelText('Dirección'), 'Calle 123 #45-67');
    await user.type(screen.getByLabelText('Ciudad'), 'Bogotá');
    await user.type(screen.getByLabelText('Departamento'), 'Cundinamarca');
    await user.type(screen.getByLabelText('Código postal'), '110111');
    await user.type(screen.getByLabelText('Celular de contacto'), '3001234567');
    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));

    await screen.findByRole('dialog', { name: 'Resumen del pago' });
    const firstKey = store.getState().payment.idempotencyKey;
    expect(firstKey).toBeTruthy();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Pagar' }));

    expect(await screen.findByText('Pago rechazado')).toBeInTheDocument();
    expect(screen.getByText('RECHAZADO')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reintentar pago' }));
    expect(await screen.findByRole('dialog', { name: 'Tarjeta y entrega' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre completo')).toHaveValue('Juan Pérez');
    expect(screen.getByLabelText('Dirección')).toHaveValue('Calle 123 #45-67');
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('');
    expect(store.getState().payment.transactionId).toBeNull();

    await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
    await user.type(screen.getByLabelText('Titular de la tarjeta'), 'Juan Pérez');
    await user.type(screen.getByLabelText('Vencimiento (MM/AA)'), '12/30');
    await user.type(screen.getByLabelText('CVC'), '123');
    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));
    await screen.findByRole('dialog', { name: 'Resumen del pago' });
    expect(store.getState().payment.idempotencyKey).toBeTruthy();
    expect(store.getState().payment.idempotencyKey).not.toBe(firstKey);
  });
});
