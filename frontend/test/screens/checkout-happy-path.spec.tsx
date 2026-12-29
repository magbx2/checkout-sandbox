import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../../src/App';
import { products } from '../msw/handlers';
import { makeStore, type TestStore } from '../helpers';

const renderApp = (store: TestStore, initialEntries: string[] = ['/']): void => {
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
      </MemoryRouter>
    </Provider>,
  );
};

const fillDetails = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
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
};

describe('5-screen approved checkout flow', () => {
  it('completes the flow and refreshes authoritative stock', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    renderApp(store);

    expect(await screen.findByText('Audífonos Inalámbricos')).toBeInTheDocument();
    const cta = screen.getAllByRole('button', { name: 'Pagar con tarjeta de crédito' })[0];
    expect(cta).toBeDefined();
    await user.click(cta as HTMLElement);

    expect(await screen.findByRole('dialog', { name: 'Tarjeta y entrega' })).toBeInTheDocument();
    await fillDetails(user);
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('4242 4242 4242 4242');
    expect(screen.getByTestId('card-brand-logo')).toHaveAttribute('aria-label', 'Tarjeta VISA');

    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));

    expect(await screen.findByRole('dialog', { name: 'Resumen del pago' })).toBeInTheDocument();
    expect(screen.getByText('Tarifa base')).toBeInTheDocument();
    expect(screen.getByText(/VISA •••• 4242/)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Pagar' }));

    expect(await screen.findByText('Pago aprobado')).toBeInTheDocument();
    expect(screen.getByText('APROBADO')).toBeInTheDocument();
    expect(store.getState().payment.reference).toMatch(/^TX-/);

    await user.click(screen.getByRole('button', { name: 'Volver a la tienda' }));
    expect(await screen.findByText('Tienda')).toBeInTheDocument();
    expect(await screen.findByText(`Disponibles: ${products[0]!.stock}`)).toBeInTheDocument();
  });
});
