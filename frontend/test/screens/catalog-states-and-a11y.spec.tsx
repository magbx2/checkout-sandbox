import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { HttpResponse, http } from 'msw';
import { env } from '../../src/config/env';
import { App } from '../../src/App';
import { server } from '../msw/server';
import { products } from '../msw/handlers';
import { makeStore, type TestStore } from '../helpers';

const API = 'http://localhost:3000/api/v1';

const renderApp = (store: TestStore = makeStore()): void => {
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    </Provider>,
  );
};

describe('catalog states and accessibility', () => {
  it('shows skeletons while loading', async () => {
    server.use(
      http.get(`${API}/products`, async () => {
        await new Promise((resolve) => setTimeout(resolve, 40));
        return HttpResponse.json({ data: products });
      }),
    );
    renderApp();
    expect(screen.getByRole('status', { name: 'Cargando productos' })).toBeInTheDocument();
    expect(await screen.findByText('Audífonos Inalámbricos')).toBeInTheDocument();
  });

  it('renders the empty catalog state', async () => {
    server.use(http.get(`${API}/products`, () => HttpResponse.json({ data: [] })));
    renderApp();
    expect(await screen.findByText('No hay productos disponibles por ahora.')).toBeInTheDocument();
  });

  it('renders a retryable error state', async () => {
    server.use(
      http.get(`${API}/products`, () =>
        HttpResponse.json(
          { type: 'about:blank', title: 'Down', status: 503, detail: 'Catálogo no disponible' },
          { status: 503 },
        ),
      ),
    );
    renderApp();
    expect(await screen.findByRole('alert')).toHaveTextContent('Catálogo no disponible');
    server.resetHandlers();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Audífonos Inalámbricos')).toBeInTheDocument();
  });

  it('disables the Agotado action and reserves image dimensions', async () => {
    renderApp();
    const soldOut = await screen.findByRole('button', { name: 'Agotado' });
    expect(soldOut).toBeDisabled();
    const image = screen.getByAltText('Audífonos Inalámbricos');
    expect(image).toHaveAttribute('width', '600');
    expect(image).toHaveAttribute('height', '600');
    expect(image).toHaveAttribute('loading', 'lazy');
  });

  it('blocks progression with announced field errors', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(
      (await screen.findAllByRole('button', { name: 'Pagar con tarjeta de crédito' }))[0] as HTMLElement,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Tarjeta y entrega' });
    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));
    expect(screen.getByRole('status')).toHaveTextContent('Ingresa el número de la tarjeta.');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText('Número de tarjeta')).toHaveAttribute('aria-invalid', 'true');
  });

  it('clears field errors in real time when the card becomes valid', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(
      (await screen.findAllByRole('button', { name: 'Pagar con tarjeta de crédito' }))[0] as HTMLElement,
    );
    await screen.findByRole('dialog', { name: 'Tarjeta y entrega' });
    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));
    expect(screen.getByRole('status')).toHaveTextContent('Ingresa el número de la tarjeta.');

    await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
    expect(screen.getByRole('status')).not.toHaveTextContent('Ingresa el número de la tarjeta.');
    expect(screen.getByLabelText('Número de tarjeta')).toHaveAttribute('aria-invalid', 'false');
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('4242 4242 4242 4242');

    await user.clear(screen.getByLabelText('Número de tarjeta'));
    expect(screen.getByRole('status')).toHaveTextContent('Ingresa el número de la tarjeta.');
  });

  it('shows a tokenization error when the gateway rejects the card', async () => {
    const user = userEvent.setup();
    const originalMock = env.gatewayMock;
    env.gatewayMock = false;
    server.use(
      http.post('https://sandbox.payments.example/v1/tokens/cards', () =>
        HttpResponse.json({ error: 'invalid' }, { status: 422 }),
      ),
    );
    renderApp();
    await user.click(
      (await screen.findAllByRole('button', { name: 'Pagar con tarjeta de crédito' }))[0] as HTMLElement,
    );
    await screen.findByRole('dialog', { name: 'Tarjeta y entrega' });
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
    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No fue posible tokenizar');
    env.gatewayMock = originalMock;
  });

  it('traps focus in the modal and closes with Escape', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(
      (await screen.findAllByRole('button', { name: 'Pagar con tarjeta de crédito' }))[0] as HTMLElement,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Tarjeta y entrega' });
    expect(dialog).toBeInTheDocument();
    const focusable = dialog.querySelectorAll<HTMLElement>('input, button, select, a[href]');
    const first = focusable[0] as HTMLElement;
    const last = focusable[focusable.length - 1] as HTMLElement;
    last.focus();
    await user.tab();
    expect(document.activeElement).toBe(first);
    first.focus();
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(last);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Tarjeta y entrega' })).not.toBeInTheDocument();
    expect(await screen.findByText('Tienda')).toBeInTheDocument();
  });
});
